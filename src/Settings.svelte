<script>
  // Settings, in a book: a page of buttons, and one page for each thing. On a phone you turn
  // from one to the other; on a wide screen they lie open side by side. Whatever you change
  // is kept at once, so there is nothing to save.
  import { onMount, tick, untrack } from 'svelte';
  import { cubicInOut } from 'svelte/easing';
  import { circle, identity, storage, room, example, forget } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { taste, calm, lasts, speedName, SPEEDS, SIZES, canStayAwake } from './taste.svelte.js';
  import { CHOICES, look as lookOf, nameOfPersona } from './people.js';
  import { VERSIONS, preferredVersion, passage, parseKey } from './bible.js';
  import { readIn, loadMarks } from './note-tools.js';
  import { lowpoly } from './lowpoly.svelte.js';
  import { resizeAvatar } from './image.js';
  import { textOf, trunc } from './content.js';
  import { dayOf, relativeDay, localDay, fmt } from './calendar.js';
  import { LIMITS } from '../shared/state.js';
  import {
    amount,
    contents as written,
    exportBackup,
    exportReadable,
    openBackup,
    importBackup,
  } from './notebook-file.js';
  import Figure from './Figure.svelte';
  import Bust from './Bust.svelte';
  import Thing from './Thing.svelte';
  import Groups from './Groups.svelte';
  import Help from './Help.svelte';
  import About from './About.svelte';
  import Devices from './Devices.svelte';
  let { wide, onperson, oninvite } = $props();

  const me = $derived(circle.me);
  const look = $derived(circle.look(identity.id));
  const others = circle.others().here;
  let version = $state(preferredVersion());
  const feedKey = `chapter.feed.${room}.${identity.id}`;
  let feed = $state(storage.get(feedKey, ''));

  const TITLES = {
    you: 'Your name and picture',
    groups: 'Switch or add a group',
    group: 'Group name and people',
    notebook: 'Export or import notebook',
    bin: 'Deleted and hidden notes',
    feed: 'RSS / Atom feed',
    reading: 'Reading and writing',
    bible: 'Bible version',
    motion: 'Look and animation',
    device: 'Use on another device',
    help: 'Help & feedback',
    about: 'About Chapter',
  };
  const SIGNS = {
    group: 'people',
    notebook: 'export',
    bin: 'trash',
    feed: 'link',
    reading: 'text',
    bible: 'book',
    motion: 'spark',
    groups: 'tiles',
    about: 'arch',
    help: 'question',
    device: 'devices',
  };
  // Places of their own, only listed here on a phone. A computer has them in its menu.
  const PLACES = { present: ['screen', 'Big screen'], map: ['globe', 'World map'] };
  const BUILD = __BUILD__;
  const page = $derived(TITLES[circle.page] ? circle.page : wide ? 'you' : '');
  const device = $derived(wide ? 'computer' : 'phone');
  // What the group shares, what only this phone remembers whatever group you are in, and the app itself.
  const parts = $derived([
    [
      circle.data.name,
      [
        ['groups', ''],
        ['group', circle.members.length === 1 ? 'Only you' : `${circle.members.length} people`],
        ...(wide ? [] : [['present', '']]),
        ['notebook', ''],
        ['bin', circle.bin.length || 'None'],
        ...(example ? [] : [['feed', feed ? 'On' : 'Off']]),
      ],
    ],
    [
      `This ${device}`,
      [
        ['reading', taste.size === 'normal' ? '' : `${SIZES.find(([id]) => id === taste.size)[1]} text`],
        ['bible', VERSIONS[version].short],
        [
          'motion',
          `${taste.people === 'low' ? 'Low poly' : 'Ink'}${taste.quiet || taste.speed === 1 ? '' : `, ${speedName(taste.speed)}`}`,
        ],
        ...(example ? [] : [['device', '']]),
      ],
    ],
    ['Chapter', [...(wide ? [] : [['map', '']]), ['help', ''], ['about', BUILD.version]]],
  ]);

  // ---- Turning pages
  let shown = $state(untrack(() => page)); // the page under the contents, until those lie over it again
  let contents = $state(),
    leaf = $state();
  let from = null;
  const open = (e, to) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    from = e.currentTarget;
    circle.go('settings', to, wide);
  };
  let back = $state(false);
  $effect(() => {
    const next = page;
    const was = untrack(() => shown);
    if (next === was) return;
    const order = Object.keys(TITLES);
    back = order.indexOf(next) < order.indexOf(was);
    if (next) {
      shown = next;
      if (!wide) tick().then(() => leaf?.querySelector('h2')?.focus({ preventScroll: true }));
      return;
    }
    (from?.isConnected ? from : contents?.querySelector('h1'))?.focus({ preventScroll: true });
    const timer = setTimeout(() => (shown = ''), still() ? 0 : lasts(620));
    return () => clearTimeout(timer);
  });
  const still = () => calm() || circle.swiped;
  // On a wide screen the page before turns away, or the one before it comes back.
  const turn = (node, { on }) => {
    const plays = wide && on && !calm();
    return {
      duration: plays ? lasts(620) : 0,
      easing: cubicInOut,
      css: (t) => `z-index: 2; transform: rotateY(${(1 - t) * -92}deg); --dusk: ${(1 - t) * 0.55}`,
    };
  };
  onMount(() =>
    (wide || !page ? contents : leaf)?.querySelector(wide || !page ? 'h1' : 'h2')?.focus({ preventScroll: true }),
  );

  // ---- You
  let name = $state(untrack(() => (me.name === 'You' ? '' : me.name)));
  let problem = $state('');
  let hop = $state(0);
  const taken = $derived(circle.data.members.filter((m) => m.id !== identity.id).map((m) => lookOf(m).persona));
  async function rename() {
    const next = name.trim();
    if (!next) return (problem = 'What should the others call you?');
    problem = '';
    if (next !== me.name) await circle.be({ name: next });
  }
  function become(persona) {
    hop++;
    circle.be({ persona, image: '' });
  }
  async function photo(e) {
    problem = '';
    try {
      circle.be({ image: await resizeAvatar(e.target.files[0]) });
    } catch (error) {
      problem = error.message;
    }
    e.target.value = '';
  }

  // ---- Bible
  const SAMPLE = parseKey('jhn.1.5.1.5');
  let verses = $state.raw({});
  $effect(() => {
    if (shown === 'bible')
      for (const v of Object.keys(VERSIONS))
        passage(SAMPLE, v).then(
          (l) => (verses = { ...verses, [v]: l.map((x) => x.text).join(' ') }),
          () => {},
        );
  });

  // ---- Look and animation: a little table that shows at once what you chose
  const company = $derived(
    [
      ...circle.members
        .filter((m) => m.id !== identity.id)
        .slice(0, 2)
        .map(lookOf),
      ...['dorothy', 'peter', 'monica'].filter((p) => p !== look.persona).map((persona) => ({ persona })),
    ].slice(0, 2),
  );
  let speaking = $state(-1);
  async function drawn(people) {
    taste.draw(people);
    if (people === 'low') await lowpoly.load();
    talk();
  }
  let clock;
  function talk() {
    clearTimeout(clock);
    if (calm()) return (speaking = -1);
    const next = (speaking + 1) % 3;
    speaking = -1;
    clock = setTimeout(() => {
      speaking = next;
      clock = setTimeout(() => (speaking = -1), lasts(1900));
    }, 30);
  }
  $effect(() => () => clearTimeout(clock));

  // ---- The group
  let groupName = $state(untrack(() => circle.data.name));
  async function renameGroup() {
    if (!groupName.trim()) return (groupName = circle.data.name);
    if (
      groupName.trim() !== circle.data.name &&
      (await circle.attempt(() => circle.command({ type: 'rename-circle', name: groupName })))
    )
      circle.say('Saved');
  }
  let hiding = $state(false);
  async function count(e) {
    const box = e.currentTarget,
      shown = box.checked;
    hiding = true;
    if (!(await circle.attempt(() => circle.command({ type: 'world-map', shown })))) box.checked = !shown;
    hiding = false;
  }
  function leave() {
    forget(room);
    location.href = location.pathname;
  }

  // ---- Export and import
  const marks = loadMarks();
  let found = $state.raw(null); // what is in the file you picked
  let wrong = $state('');
  let adding = $state('');
  let added = $state('');
  let leaving = $state(''),
    failed = $state(false);
  async function bringOut(save) {
    if (leaving && !failed) return;
    failed = false;
    try {
      await save((i, of) => (leaving = `Collecting photos, ${i} of ${of}…`));
      leaving = '';
    } catch (error) {
      failed = true;
      leaving = error.message;
    }
  }
  async function pick(e) {
    wrong = added = '';
    found = null;
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      found = await openBackup(file);
    } catch (error) {
      wrong = error.message;
    }
  }
  async function bringIn() {
    wrong = '';
    adding = 'Importing…';
    try {
      const n = await importBackup(found, (i, of) => of > 1 && (adding = `Importing ${i} of ${of}…`));
      added = n
        ? `${n === 1 ? '1 note' : `${n} notes`} added to ${circle.data.name}.`
        : 'Everything in this file is already here.';
      found = null;
    } catch (error) {
      wrong = `${error.message.replace('Your text is still here — try again.', '')} What came in so far is kept. Import again to add the rest.`;
    }
    adding = '';
  }

  // ---- Deleted and hidden. A photo takes space, so a deleted one is kept for a while, not for ever.
  const until = (n) =>
    n.deleted && n.image && n.deletedAt
      ? `, kept until ${fmt(localDay(new Date(n.deletedAt + LIMITS.photoDays * 86400000)), { day: 'numeric', month: 'long' })}`
      : '';
  const putBack = ({ topic, note }) => {
    if (!note) return circle.attempt(() => circle.command({ type: 'restore-topic', topicId: topic.id }));
    if (!note.deleted) return circle.hide(note.id, false);
    return circle.attempt(() => circle.command({ type: 'restore-note', topicId: topic.id, noteId: note.id }));
  };

  // ---- The feed: a private link of your own, which only the server can undo
  let busy = $state(false);
  async function subscribe(e) {
    const on = e.currentTarget.checked;
    busy = true;
    const ok = await circle.attempt(async () => {
      const { url = '' } = await circle.client.memberRequest('subscription', { action: on ? 'issue' : 'revoke' });
      storage.set(feedKey, (feed = url));
    });
    busy = false;
    if (!ok) e.target.checked = !on;
  }
  let told = $state(''); // what happened to the link, for a moment
  let toldTimer;
  async function copy() {
    let ok = true;
    try {
      await navigator.clipboard.writeText(feed);
    } catch {
      ok = false;
      document.getElementById('feed-link')?.select();
    }
    told = ok ? 'Copied' : 'Couldn’t copy. It is selected, so copy it by hand.';
    clearTimeout(toldTimer);
    toldTimer = setTimeout(() => (told = ''), ok ? 2000 : 6000);
  }
</script>

{#snippet way(to, value)}
  <li>
    <a class="way" href="#settings-{to}" aria-current={page === to ? 'page' : null} onclick={(e) => open(e, to)}>
      <span class="way-sign">{@html icon(SIGNS[to])}</span><b>{TITLES[to]}</b>{#if value}<small>
          {value}
        </small>{/if}{@html icon('right')}
    </a>
  </li>
{/snippet}
{#snippet place(to)}
  <li>
    <a
      class="way"
      href="#{to}"
      onclick={(e) => {
        e.preventDefault();
        circle.go(to);
      }}
    >
      <span class="way-sign">{@html icon(PLACES[to][0])}</span><b>{PLACES[to][1]}</b>{@html icon('right')}
    </a>
  </li>
{/snippet}
{#snippet turnOn(key, title, about, off = false)}
  <label class="switch-row">
    <span><b>{title}</b><small>{about}</small></span><input
      type="checkbox"
      switch
      role="switch"
      checked={taste[key] && !off}
      disabled={off}
      onchange={(e) => taste.turn(key, e.currentTarget.checked)}
    />
  </label>
{/snippet}

<div class="settings" class:spread={wide}>
  <div class="opened">
    <div
      class="folio contents"
      class:turned={!wide && !!page}
      class:at-once={still()}
      inert={!wide && !!page}
      bind:this={contents}
    >
      <header class="folio-head">
        {#if wide}<button type="button" class="round" aria-label="Back to the notes" onclick={() => circle.go('room')}>
            {@html icon('left')}
          </button>{/if}
        <h1 tabindex="-1">Settings</h1>
      </header>
      <div class="plate-scene"><Figure {look} size={wide ? 112 : 128} turn={hop} /></div>
      <div class="plate">
        <b>{circle.called}</b><a
          class="btn"
          class:primary={page === 'you'}
          href="#settings-you"
          aria-current={page === 'you' ? 'page' : null}
          onclick={(e) => open(e, 'you')}
        >
          {@html icon('edit')}Edit name and picture
        </a>
      </div>
      {#each parts as [title, lines]}
        <h2 class="part">{title}</h2>
        <ul class="ways">
          {#each lines as [to, value] (to)}{#if PLACES[to]}{@render place(to)}{:else}{@render way(
                to,
                value,
              )}{/if}{/each}
        </ul>
      {/each}
    </div>

    <div class="folio-room" inert={!wide && !page} bind:this={leaf}>
      {#key shown}
        {#if shown}
          <section
            class="folio page-{shown}"
            aria-labelledby="leaf-{shown}"
            in:turn={{ on: back }}
            out:turn={{ on: !back }}
          >
            <header class="folio-head">
              {#if !wide}<button
                  type="button"
                  class="round"
                  aria-label="Back to Settings"
                  onclick={() => circle.go('settings')}
                >
                  {@html icon('left')}
                </button>{/if}
              <h2 id="leaf-{shown}" tabindex="-1">{TITLES[shown]}</h2>
            </header>

            {#if shown === 'you'}
              {#if !wide}<div class="plate-scene"><Figure {look} size={132} turn={hop} /></div>{/if}
              <div class="folio-body">
                <p class="sees">
                  Everyone in {circle.data.name} sees this.{others.length
                    ? ' Your other groups keep the name and picture you have there.'
                    : ''}
                </p>
                <label class="label">
                  Your name<input
                    class="input"
                    bind:value={name}
                    maxlength="30"
                    autocomplete="given-name"
                    enterkeyhint="done"
                    aria-invalid={!!problem && !name.trim()}
                    onchange={rename}
                    onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                </label>
                {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
                <fieldset class="label">
                  <legend>How you look</legend>
                  <div class="cast">
                    {#each CHOICES as p (p)}
                      <label class="cast-one">
                        <input
                          type="radio"
                          name="persona"
                          value={p}
                          checked={!look.image && look.persona === p}
                          onchange={() => become(p)}
                        /><span class="cast-edge"><Bust stand look={{ persona: p }} size={56} /></span><span>
                          {nameOfPersona(p).split(' ').at(-1)}
                        </span>{#if taken.includes(p)}<span class="sr">, someone here has this one</span>{/if}
                      </label>
                    {/each}
                  </div>
                </fieldset>
                <div class="row wrap">
                  <label class="btn small file">
                    {@html icon('photo')}{look.image ? 'Change photo' : 'Use a photo instead'}<input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onchange={photo}
                    />
                  </label>
                  {#if look.image}<button
                      type="button"
                      class="btn small ghost"
                      onclick={() => circle.be({ image: '' })}
                    >
                      Remove photo
                    </button>{/if}
                </div>
                <fieldset class="label">
                  <legend>Your role <small>shown on your notes</small></legend>
                  <div class="seg">
                    {#each [['', 'Member'], ['guest', 'Guest'], ['speaker', 'Speaker']] as [value, text]}<label>
                        <input
                          type="radio"
                          name="role"
                          {value}
                          checked={(me.tag ?? '') === value}
                          onchange={() => circle.be({ tag: value || null })}
                        />{text}
                      </label>{/each}
                  </div>
                </fieldset>
              </div>
            {:else if shown === 'bible'}
              <div class="folio-body">
                <p class="sees">Verses you tap open in this one.</p>
                <fieldset class="bibles">
                  <legend class="sr">Bible version</legend>
                  {#each Object.entries(VERSIONS) as [id, v]}
                    <label class="rendering">
                      <input
                        type="radio"
                        name="version"
                        value={id}
                        checked={version === id}
                        onchange={() => readIn((version = id))}
                      /><span><b>{v.name}</b><small>{v.note}</small><q>{verses[id] ?? ''}</q></span>
                    </label>
                  {/each}
                </fieldset>
              </div>
            {:else if shown === 'motion'}
              <div class="little-table" aria-hidden="true">
                <ul>
                  {#each [company[0], look, company[1]] as who, i}<li>
                      <Figure
                        look={who}
                        size={wide ? 88 : 82}
                        shade={i === 1}
                        enter={false}
                        scene={speaking === i ? 'post' : ''}
                      />{#if speaking === i}<span class="says"><i></i><i></i><i></i></span>{/if}{#if i < 2}<Thing
                          kind={i ? 'candle' : 'cup'}
                        />{/if}
                    </li>{/each}
                </ul>
                <i class="plank"></i>
              </div>
              <div class="folio-body">
                <fieldset class="label">
                  <legend>How people are drawn</legend>
                  <div class="seg">
                    {#each [['ink', 'Ink'], ['low', 'Low poly']] as [value, text]}<label>
                        <input
                          type="radio"
                          name="people"
                          {value}
                          checked={taste.people === value}
                          onchange={() => drawn(value)}
                        />{text}
                      </label>{/each}
                  </div>
                  {#if lowpoly.failed && taste.people === 'low'}<p class="sees" role="status">
                      Couldn’t load the low-poly people, so everyone stays in ink.
                    </p>{/if}
                </fieldset>
                {#if taste.quiet}
                  <p class="sees">Your {device} asks for less motion, so everything here keeps still.</p>
                {:else}
                  <label class="label pace">
                    <span>Animation speed<output>{speedName(taste.speed)}</output></span>
                    <input
                      type="range"
                      min="0"
                      max={SPEEDS.length - 1}
                      step="1"
                      value={SPEEDS.indexOf(taste.speed)}
                      aria-valuetext={speedName(taste.speed)}
                      style="--fill: {(SPEEDS.indexOf(taste.speed) / (SPEEDS.length - 1)) * 100}%"
                      oninput={(e) => taste.pace(SPEEDS[e.currentTarget.value])}
                      onchange={talk}
                    />
                    <span class="ends" aria-hidden="true"><i>Off</i><i>Normal</i><i>Fast</i></span>
                  </label>
                  <div class="card">
                    {@render turnOn(
                      'drift',
                      'Moving background',
                      'Books and crosses drift slowly behind everything',
                      !taste.speed,
                    )}
                  </div>
                {/if}
              </div>
            {:else if shown === 'reading'}
              <div class="folio-body">
                <fieldset class="label">
                  <legend>Text size</legend>
                  <div class="seg sizes">
                    {#each SIZES as [id, text, by]}<label>
                        <input
                          type="radio"
                          name="size"
                          value={id}
                          checked={taste.size === id}
                          onchange={() => taste.read(id)}
                          aria-label={text}
                        /><span style="font-size: {16 * by}px">Aa</span><small>{text}</small>
                      </label>{/each}
                  </div>
                </fieldset>
                <p class="note-text sizes-show" aria-hidden="true">Bearing with one another in love.</p>
                <div class="card">
                  {@render turnOn('verses', 'Show verses under notes', 'The passage itself, when a note mentions one')}
                  {@render turnOn(
                    'suggest',
                    'Suggest verses',
                    'Sends your words to be read by an AI, only when you tap the button',
                  )}
                  {@render turnOn(
                    'tell',
                    'Say when others write',
                    'A short line at the bottom, like “Anna added a note”',
                  )}
                  {@render turnOn(
                    'awake',
                    'Keep the screen on',
                    canStayAwake ? 'While a gathering is open' : 'Not possible at this address. It needs https.',
                    !canStayAwake,
                  )}
                </div>
              </div>
            {:else if shown === 'notebook'}
              <div class="folio-body">
                <section class="card doing">
                  <h3>Export</h3>
                  <p class="sees">
                    {written().length
                      ? `Everything in ${circle.data.name}: ${amount(written())}${written().some((t) => t.notes.some((n) => marks[n.id]?.length)) ? ', and your own highlights' : ''}.`
                      : 'There is nothing to export yet.'}
                  </p>
                  <button
                    type="button"
                    class="btn primary block"
                    disabled={!written().length}
                    onclick={() => bringOut(exportReadable)}
                  >
                    {@html icon('book')}Export to read or print
                  </button>
                  <button
                    type="button"
                    class="btn block"
                    disabled={!written().length}
                    onclick={() => bringOut(exportBackup)}
                  >
                    {@html icon('export')}Export a backup file
                  </button>
                  {#if leaving}<p class={failed ? 'problem' : 'sees'} role={failed ? 'alert' : 'status'}>
                      {leaving}
                    </p>{/if}
                </section>
                <section class="card doing">
                  <h3>Import</h3>
                  {#if found}
                    <p class="sees">
                      <b>{found.name}</b>: {found.amount}. They will be added to {circle.data.name} for everyone. Nothing
                      here is replaced.
                    </p>
                    <button type="button" class="btn primary block" disabled={!!adding} onclick={bringIn}>
                      {adding || 'Import'}
                    </button>
                    {#if !adding}<button type="button" class="btn ghost block" onclick={() => (found = null)}>
                        Cancel
                      </button>{/if}
                  {:else}
                    <p class="sees">Adds the notes from a backup file to {circle.data.name}.</p>
                    <label class="btn block file">
                      {@html icon('import')}Import a backup file<input
                        type="file"
                        accept=".json,application/json"
                        onchange={pick}
                      />
                    </label>
                  {/if}
                  <p class="told" role="status">{added}</p>
                  {#if wrong}<p class="problem" role="alert">{wrong}</p>{/if}
                </section>
              </div>
            {:else if shown === 'bin'}
              <div class="folio-body">
                {#if circle.bin.length}
                  <ul class="card">
                    {#each circle.bin as gone (gone.id)}
                      <li class="gone">
                        <span>
                          <b>
                            {gone.note
                              ? trunc(textOf(gone.note), 90) || (gone.note.image ? 'A photo' : 'A sketch')
                              : gone.topic.title}
                          </b><small>
                            {gone.note
                              ? `${gone.note.deleted ? 'Deleted' : `${circle.name(gone.note.authorId)}, hidden`} in ${gone.topic.title}${until(gone.note)}`
                              : `Gathering, ${relativeDay(dayOf(gone.topic))}`}
                          </small>
                        </span><button type="button" class="btn small" onclick={() => putBack(gone)}>Put back</button>
                      </li>
                    {/each}
                  </ul>
                {:else}
                  <p class="sees">
                    Nothing here. Tap ⋯ on a note to delete your own, or to hide someone else’s from yourself.
                  </p>
                {/if}
              </div>
            {:else if shown === 'group'}
              <div class="folio-body">
                <label class="label">
                  Group name, the same for everyone<input
                    class="input"
                    bind:value={groupName}
                    maxlength="60"
                    enterkeyhint="done"
                    onchange={renameGroup}
                    onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                </label>
                <ul class="faces">
                  {#each circle.members as m (m.id)}
                    <li>
                      <button
                        type="button"
                        class:you={m.id === identity.id}
                        onclick={(e) => (m.id === identity.id ? open(e, 'you') : onperson(m.id))}
                      >
                        <span class="face">
                          <Bust stand look={circle.look(m.id)} size={68} shade={m.id === identity.id} />
                        </span><span class="face-name">
                          {m.id === identity.id ? circle.called : circle.name(m.id)}
                        </span>{#if circle.role(m.id) || (m.id === identity.id && circle.called !== 'You')}<span
                            class="face-tag"
                          >
                            {[m.id === identity.id && circle.called !== 'You' && 'You', circle.role(m.id)]
                              .filter(Boolean)
                              .join(', ')}
                          </span>{/if}
                      </button>
                    </li>
                  {/each}
                </ul>
                {#if !example}<button type="button" class="btn block" onclick={oninvite}>
                    {@html icon('invite')}Invite someone
                  </button>{/if}
                {#if !example}
                  <label class="switch-row card">
                    <span>
                      <b>Count us on the world map</b><small>
                        Only as one more group in your country. No name, no notes, no link.
                      </small>
                    </span><input
                      type="checkbox"
                      switch
                      role="switch"
                      checked={!circle.data.offMap}
                      disabled={hiding}
                      onchange={count}
                    />
                  </label>
                  <button type="button" class="btn block warn" onclick={leave}>
                    {@html icon('close')}Remove from this {device}
                  </button>
                  <p class="sees">
                    Only takes {circle.data.name} off your list. The notes stay, and your invitation link opens it again.
                  </p>
                {/if}
              </div>
            {:else if shown === 'feed'}
              <div class="folio-body">
                <label class="switch-row card">
                  <span><b>New notes in your feed reader</b><small>A private link, only for you</small></span><input
                    type="checkbox"
                    switch
                    role="switch"
                    checked={!!feed}
                    disabled={busy}
                    onchange={subscribe}
                  />
                </label>
                {#if feed}
                  <div class="feed-link">
                    <input
                      id="feed-link"
                      class="input"
                      readonly
                      value={feed}
                      aria-label="Your feed link"
                      onfocus={(e) => e.currentTarget.select()}
                    /><button type="button" class="btn primary" onclick={copy}>Copy</button>
                  </div>
                {/if}
                <p class="sees told" role="status">{told}</p>
                <p class="sees">
                  {feed
                    ? 'Anyone who has this link can read the group’s notes. Turn it off and it stops working.'
                    : 'For people who follow news in an app like Feedly or NetNewsWire: the group’s notes, replies and gatherings then show up there. Nothing is shared until you turn it on.'}
                </p>
              </div>
            {:else if shown === 'about'}
              <About build={BUILD} />
            {:else if shown === 'help'}
              <Help {wide} {device} build={BUILD} />
            {:else if shown === 'device'}
              <Devices {wide} />
            {:else if shown === 'groups'}
              <div class="folio-body">
                <Groups />
              </div>
            {/if}
          </section>
        {/if}
      {/key}
    </div>
  </div>
</div>
