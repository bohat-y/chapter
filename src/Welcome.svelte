<script>
  // The front door. Invited: write your name and knock. New here: come in and look around,
  // or start a group of your own. Or be who you are on another device.
  import { flushSync, onMount, tick, untrack } from 'svelte';
  import { circle, identity, home, example, replay, room, myCircles, bringing } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { freeChoice, look, nameOfPersona, calm } from './people.js';
  import Door from './Door.svelte';
  import Figure from './Figure.svelte';
  import Choices from './Choices.svelte';
  import { lookAt, take } from './handover.js';
  import { tidy, spaced, CODE } from '../shared/handover.js';
  let { onin } = $props();

  // Each step is its own address, so Back always goes where you expect:
  // hello (the front door) → start (?start) or me (#me, a code from another device), or join (a group's link).
  const step = bringing ? 'me' : !home ? 'join' : new URLSearchParams(location.search).has('start') ? 'start' : 'hello';
  const mineBefore = myCircles();
  const members = home ? [] : circle.members.filter((m) => m.id !== identity.id && m.name !== 'You');
  let name = $state(identity.name ?? '');
  let persona = $state(identity.name && identity.persona ? identity.persona : freeChoice(members));
  let circleName = $state('');
  let choosing = $state(false);
  let busy = $state(false);
  let problem = $state('');
  let turn = $state(0);
  let input = $state(null);
  let door = $state(null);
  let going = $state(false); // the scene has taken over; the form steps aside
  let kept = $state(0); // the notebook behind it keeps room for a scrollbar; the scene stays as wide as it was
  let since = 0;

  // The arch fills whatever the form leaves free, also with the keyboard up. Once you knock it
  // moves to the middle of the whole screen.
  let wide = $state(0),
    tall = $state(0),
    top = $state(0),
    screenWide = $state(0),
    screenTall = $state(0),
    pageTall = $state(0),
    formTall = $state(0);
  let stage = $state.raw(),
    page = $state.raw(),
    form = $state.raw();
  // Only an invitation has a line above the sign.
  const high = step === 'join' ? 540 : 508;
  const spot = $derived.by(() => {
    if (!going) {
      const k = Math.max(0.3, Math.min(wide / 390, (tall - 6) / high, 1.3));
      return { k, x: (wide - 390 * k) / 2, y: top + tall - 540 * k };
    }
    const k = Math.min(screenWide / 390, (screenTall - 24) / high, 1.3);
    return { k, x: (screenWide - 390 * k) / 2, y: (screenTall - high * k) / 2 - (540 - high) * k };
  });
  // The stage sits in the middle, so it moves with anything that changes height, also when it stays as tall itself.
  $effect(() => {
    void [tall, pageTall, formTall];
    top = stage?.offsetTop ?? 0;
  });

  const taken = members.map((m) => look(m).persona);
  const typed = $derived(name.trim());
  const twin = $derived(
    typed && members.some((m) => m.id !== identity.id && m.name.toLowerCase() === typed.toLowerCase()) && typed,
  );
  // ---- Who you are on another device: its code, then whether that is you
  const device = matchMedia('(min-width: 960px)').matches ? 'computer' : 'phone';
  const was = mineBefore.length ? identity.name : '';
  let who = $state.raw(null); // { id, name, persona, image, groups, marks }
  let company = $state.raw([]); // who is at the table you are going to
  let code = $state('');
  if (bringing) {
    code = spaced(tidy(location.hash.slice(4)));
    history.replaceState(history.state, '', '#me'); // not something to keep in the history
  }
  const more = $derived(who ? who.groups.length - 1 : 0);
  function typing(e) {
    code = /#me-(\S+)/.exec(code)?.[1] ?? code; // the whole link, pasted
    const next = tidy(code);
    problem = /[aeiou01]/i.test(code) ? 'A code never has A, E, I, O, U, 0 or 1. Please look again.' : '';
    // Not while somebody corrects a letter in the middle.
    if (e.currentTarget.selectionStart === code.length) code = spaced(next);
    if (next.length === CODE && !e.inputType?.startsWith('delete')) find();
  }
  async function find(e) {
    e?.preventDefault();
    if (busy) return;
    if (tidy(code).length !== CODE) {
      problem = `The code has ${CODE} letters and digits.`;
      return input?.focus();
    }
    busy = true;
    problem = '';
    try {
      const found = await lookAt(tidy(code));
      who = found.id === identity.id ? { ...found, name: identity.name } : found; // another group may know you by another name
      input?.blur();
      tick().then(() => form.querySelector('h1')?.focus());
    } catch (error) {
      problem = error.message;
    }
    busy = false;
  }
  async function thatIsMe() {
    if (busy) return;
    busy = true;
    problem = '';
    const show = !calm();
    if (show) begin();
    const knocked = show ? door.knock() : null;
    let rooms;
    try {
      rooms = await take(tidy(code));
    } catch (error) {
      await knocked;
      door?.reset();
      over();
      problem = error.message;
      busy = going = false;
      if (![404, 410].includes(error.status)) return;
      who = null; // somebody was faster, or it ran out: this needs another code
      code = '';
      return tick().then(() => input?.focus());
    }
    // From here on you are who you are; if the way in fails, its own address will do.
    const to = room || rooms[0] || ''; // from an invitation you go to that group
    try {
      await circle.arrive(to, async (enter) => {
        company = circle.members.filter((m) => m.id !== identity.id && m.name !== 'You');
        who = { ...who, ...look(circle.me), name: circle.me.name };
        await walkIn(enter, knocked);
      });
      circle.stir(identity.id, 'hop');
    } catch {
      location.replace(location.pathname + (to ? `?room=${to}` : ''));
    }
  }
  const HELLO = [
    // the three you meet in the example, so the table you see is the one you get
    { id: 'sample-mara', look: { persona: 'dorothy' }, name: '' },
    { id: 'sample-leah', look: { persona: 'perpetua' }, name: '' },
    { id: 'sample-jonah', look: { persona: 'peter' }, name: '' },
  ];
  // The table inside: a few who are already here, and the seat kept for you.
  const others = $derived(step === 'me' ? company : members);
  const seats = $derived(
    step === 'hello'
      ? HELLO
      : [
          ...others.slice(-3).map((m) => ({ id: m.id, look: look(m), name: m.name })),
          { id: 'you', you: true, look: who ?? { persona }, name: who?.name ?? typed },
        ],
  );
  const sign = $derived(
    step === 'hello'
      ? 'Chapter'
      : step === 'me'
        ? (circle.data?.name ?? ((!room && who?.groups[0]) || 'Chapter'))
        : step === 'start'
          ? circleName.trim() || 'Our group'
          : circle.data.name,
  );

  function begin() {
    since = performance.now();
    page.style.setProperty('--porch-top', `${form.offsetTop}px`);
    kept = screenWide;
    going = true;
    circle.arriving = true;
    document.documentElement.classList.add('arriving');
  }
  function over() {
    circle.arriving = false;
    document.documentElement.classList.remove('arriving', 'landing');
  }
  // The notebook is put behind the scene while the doors are still shut and nothing moves, so
  // nothing stutters on the way in; then the scene goes.
  async function walkIn(enter, knocked) {
    await knocked;
    if (going) {
      flushSync(enter);
      if (knocked) await door.open();
      await door.enter();
    } else enter();
    over();
    onin();
  }
  // A tap hurries the scene along, but not the tap that started it.
  const hurry = () => going && performance.now() - since > 350 && door?.skip();
  onMount(() => {
    if (step === 'hello') import('./example.js'); // so walking in never waits
    if (step === 'me' && code) find();
    else if (step === 'me') input?.focus();
  });
  async function go(e) {
    e.preventDefault();
    if (busy) return;
    if (!typed) {
      problem = 'What should the others call you?';
      input?.focus();
      return;
    }
    busy = true;
    problem = '';
    input?.blur();
    // Knock while the circle answers; the doors only open once it has.
    const show = !calm();
    if (show) begin();
    const knocked = show ? door.knock() : null;
    try {
      const reveal = (enter) => walkIn(enter, knocked);
      if (step === 'start') await circle.start(typed, persona, circleName.trim(), reveal);
      else await circle.join(typed, persona, reveal);
      circle.stir(identity.id, 'hop');
    } catch (error) {
      await knocked;
      door?.reset();
      over();
      problem = error.message;
      busy = going = false;
    }
  }
  // Trying it out: the door already stands open, so just walk in.
  async function lookAround(e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    if (busy) return;
    busy = true;
    try {
      await circle.tryExample(async (enter) => {
        if (!calm()) begin();
        await walkIn(enter);
      });
      circle.stir(identity.id, 'hop');
    } catch {
      location.href = '?example';
    }
  }
  const href = untrack(() => location.pathname);
  const away = location.pathname + location.search; // without the #, so it loads anew
</script>

<svelte:window bind:innerHeight={screenTall} onpageshow={(e) => e.persisted && location.reload()} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
  class="welcome"
  class:going
  style:width={going ? `${kept}px` : null}
  bind:this={page}
  bind:clientWidth={screenWide}
  bind:clientHeight={pageTall}
  onclick={hurry}
>
  <div class="stage" style="--high: {high}" bind:this={stage} bind:clientWidth={wide} bind:clientHeight={tall}></div>
  {#if wide}<Door
      bind:this={door}
      {...spot}
      moving={going}
      {sign}
      {seats}
      ajar={step === 'hello'}
      kicker={step === 'join' ? 'You’re invited to' : ''}
      greeting={step === 'start' ? 'Come in!' : `Come in, ${who?.name ?? (typed || 'friend')}!`}
    />{/if}

  <main class="porch" bind:this={form} bind:clientHeight={formTall} inert={going}>
    <p class="sr" role="status">{going ? 'Opening the door…' : ''}</p>
    {#if step === 'hello'}
      <h1>Take notes together, while you talk</h1>
      <p class="lead">
        For Bible studies and small groups. Everyone writes on their own phone, and it all lands on one shared page.
      </p>
      <div class="stack">
        {#each mineBefore.slice(0, 3) as c, i (c.room)}<a
            class="btn big block"
            class:primary={i === 0}
            href="?room={c.room}"
          >
            <span class="clip">{i ? '' : 'Back to '}{c.name}</span>
          </a>{/each}
        {#if mineBefore.length > 3}
          <details class="earlier">
            <summary>{mineBefore.length - 3} more</summary>
            <ul>
              {#each mineBefore.slice(3) as c (c.room)}<li>
                  <a class="btn big block" href="?room={c.room}"><span class="clip">{c.name}</span></a>
                </li>{/each}
            </ul>
          </details>
        {/if}
        <a class="btn big block" class:primary={!mineBefore.length} href="?start">
          Start a {mineBefore.length ? 'new ' : ''}group
        </a>
        <a class="btn big block ghost" href="?example" onclick={lookAround}>Look at an example</a>
      </div>
      {#if !mineBefore.length}<p class="quiet">
          Been invited? Open the link you were sent, or point your camera at the code.
        </p>{/if}
      <a class="link back other" href="#me">{@html icon('devices')}I use Chapter on another device</a>
    {:else if step === 'me' && who}
      <div class="is-it"><Figure look={who} size={74} shade /></div>
      <h1 tabindex="-1">{who.id === identity.id ? `You’re ${who.name} here already` : 'Is this you?'}</h1>
      <p class="lead">
        {#if who.id === identity.id}This brings over the groups and highlights you added on your other device.{:else}This
          code is for <b>{who.name}</b>{#if who.groups[0]}{' '}in <b>{who.groups[0]}</b>{more > 0
              ? ` and ${more} more ${more === 1 ? 'group' : 'groups'}`
              : ''}{/if}. If somebody else sent it to you, say no: that person could change everything you write.{/if}
      </p>
      {#if was && who.id !== identity.id}<p class="lead">
          {was === who.name
            ? 'Your groups and notes from here'
            : `On this ${device} you’re ${was} now. ${was}’s groups and notes`} come along. This can’t be undone.
        </p>{/if}
      <div class="stack">
        {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
        <button
          type="button"
          class="btn primary big block"
          class:yes={who.id !== identity.id}
          disabled={busy}
          onclick={thatIsMe}
        >
          {who.id === identity.id ? 'Bring them over' : 'Yes, it’s me'}
        </button>
        <a class="btn big block" class:ghost={who.id === identity.id} class:no={who.id !== identity.id} href={away}>
          {who.id === identity.id ? 'Not now' : 'No, it’s not me'}
        </a>
      </div>
    {:else if step === 'me'}
      <h1>Use Chapter on this {device}</h1>
      <p class="lead" id="where">
        On your other device, open Settings (in the Menu on a computer), then “Use on another device”. Type the code it
        shows.
      </p>
      <form onsubmit={find}>
        <label class="sr" for="code">The code from your other device</label>
        <input
          id="code"
          class="input code"
          bind:this={input}
          bind:value={code}
          oninput={typing}
          placeholder="XXXX XXXX"
          autocomplete="one-time-code"
          autocapitalize="characters"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="go"
          aria-describedby="where"
          aria-invalid={!!problem}
        />
        {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
        <button type="submit" class="btn primary big block" disabled={busy}>Continue</button>
        <a class="link back" href={away}>{@html icon('left')}Back</a>
      </form>
    {:else}
      <form onsubmit={go}>
        {#if step === 'start'}
          <label class="sr" for="circle-name">Name of your group</label>
          <input
            id="circle-name"
            class="input"
            bind:value={circleName}
            maxlength="60"
            placeholder="Name your group (optional)"
            autocomplete="off"
            enterkeyhint="next"
          />
        {:else}
          <h1 class="sr">{circle.data.name}</h1>
        {/if}
        <div class="row">
          <label class="sr" for="your-name">Your name</label>
          <input
            id="your-name"
            class="input grow"
            bind:this={input}
            bind:value={name}
            maxlength="30"
            placeholder="Your first name"
            autocomplete="given-name"
            enterkeyhint="go"
            aria-invalid={!!problem && !typed}
          />
          <button
            type="button"
            class="my-figure"
            aria-expanded={choosing}
            aria-controls="figures"
            aria-label="Change your figure, now {nameOfPersona(persona)}"
            onclick={() => {
              choosing = !choosing;
              input?.blur();
            }}
          >
            <Figure look={{ persona }} size={46} {turn} />
          </button>
        </div>
        {#if choosing}
          <div id="figures"><Choices bind:persona {taken} onpick={() => turn++} /></div>
        {:else if twin}
          <p class="quiet" role="status">
            There’s already a {twin} here. If that’s you, <a class="link" href="#me">use your other device’s code</a>.
            If not, add an initial.
          </p>
        {:else}
          <p class="quiet">Tap your figure to change it.</p>
        {/if}
        {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
        <button type="submit" class="btn primary big block" disabled={busy}>
          {@html icon(step === 'start' ? 'plus' : 'knock')}{step === 'start' ? 'Start the group' : 'Knock'}
        </button>
        {#if step === 'join'}<p class="quiet centre">
            {example
              ? 'This is the example. Nothing is saved.'
              : 'Anyone with this link can read what’s written inside.'}
          </p>
          {#if replay}<a class="link back" href={example ? '?example' : `?room=${room}`}>
              {@html icon('left')}Only a preview, go back
            </a>{/if}{:else}<a class="link back" {href}>{@html icon('left')}Back</a>{/if}
      </form>
    {/if}
  </main>
</div>
