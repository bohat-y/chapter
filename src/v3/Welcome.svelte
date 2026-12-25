<script>
  // The front door. Invited: write your name and knock. New here: come in and look around,
  // or start a group of your own.
  import { flushSync, onMount, untrack } from 'svelte';
  import { circle, identity, home, example, replay, room, myCircles } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { freeChoice, look, nameOfPersona, calm } from './people.js';
  import Door from './Door.svelte';
  import Figure from './Figure.svelte';
  import Choices from './Choices.svelte';
  let { onin } = $props();

  // Each step is its own address, so Back always goes where you expect:
  // hello (the front door) → start (?start), or join (a group's link).
  const step = !home ? 'join' : new URLSearchParams(location.search).has('start') ? 'start' : 'hello';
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
  let kept = 0; // the notebook behind it keeps room for a scrollbar; the scene stays as wide as it was
  let since = 0;

  // The arch fills whatever the form leaves free, also with the keyboard up. Once you knock it
  // moves to the middle of the whole screen.
  let wide = $state(0), tall = $state(0), top = $state(0), screenWide = $state(0), screenTall = $state(0), pageTall = $state(0), formTall = $state(0);
  let stage = $state.raw(), page = $state.raw(), form = $state.raw();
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
  const twin = $derived(typed && members.some((m) => m.id !== identity.id && m.name.toLowerCase() === typed.toLowerCase()) && typed);
  const HELLO = [
    // the three you meet in the example, so the table you see is the one you get
    { id: 'sample-mara', look: { persona: 'dorothy' }, name: '' },
    { id: 'sample-leah', look: { persona: 'perpetua' }, name: '' },
    { id: 'sample-jonah', look: { persona: 'peter' }, name: '' },
  ];
  // The table inside: a few who are already here, and the seat kept for you.
  const seats = $derived(step === 'hello' ? HELLO : [...members.slice(-3).map((m) => ({ id: m.id, look: look(m), name: m.name })), { id: 'you', you: true, look: { persona }, name: typed }]);
  const sign = $derived(step === 'hello' ? 'Chapter' : step === 'start' ? circleName.trim() || 'Our group' : circle.data.name);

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
  // The notebook is put behind the scene while you walk in; then the scene goes.
  async function walkIn(enter) {
    if (going) await door.enter(() => flushSync(enter));
    else enter();
    over();
    onin();
  }
  // A tap hurries the scene along, but not the tap that started it.
  const hurry = () => going && performance.now() - since > 350 && door?.skip();
  onMount(() => void (step === 'hello' && import('./example.js'))); // so walking in never waits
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
    const opened = async () => {
      if (!show) return;
      await knocked;
      await door.open();
    };
    try {
      const reveal = async (enter) => {
        await opened();
        await walkIn(enter);
      };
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
</script>

<svelte:window bind:innerHeight={screenTall} onpageshow={(e) => e.persisted && location.reload()} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="welcome" class:going style:width={going ? `${kept}px` : null} bind:this={page} bind:clientWidth={screenWide} bind:clientHeight={pageTall} onclick={hurry}>
  <div class="stage" style="--high: {high}" bind:this={stage} bind:clientWidth={wide} bind:clientHeight={tall}></div>
  {#if wide}<Door bind:this={door} {...spot} moving={going} {sign} {seats} ajar={step === 'hello'} kicker={step === 'join' ? 'You’re invited to' : ''} greeting={step === 'start' ? 'Come in!' : `Come in, ${typed || 'friend'}!`} />{/if}

  <main class="porch" bind:this={form} bind:clientHeight={formTall} inert={going}>
    <p class="sr" role="status">{going ? 'Opening the door…' : ''}</p>
    {#if step === 'hello'}
      <h1>Take notes together, while you talk</h1>
      <p class="lead">For Bible studies and small groups. Everyone writes on their own phone, and it all lands on one shared page.</p>
      <div class="stack">
        {#each mineBefore.slice(0, 3) as c, i (c.room)}<a class="btn big block" class:primary={i === 0} href="?room={c.room}"><span class="clip">{i ? '' : 'Back to '}{c.name}</span></a>{/each}
        {#if mineBefore.length > 3}
          <details class="earlier"><summary>{mineBefore.length - 3} more</summary>
            <ul>{#each mineBefore.slice(3) as c (c.room)}<li><a class="btn big block" href="?room={c.room}"><span class="clip">{c.name}</span></a></li>{/each}</ul>
          </details>
        {/if}
        <a class="btn big block" class:primary={!mineBefore.length} href="?start">Start a {mineBefore.length ? 'new ' : ''}group</a>
        <a class="btn big block ghost" href="?example" onclick={lookAround}>Look at an example</a>
      </div>
      {#if !mineBefore.length}<p class="quiet">Been invited? Open the link you were sent, or point your camera at the code.</p>{/if}
    {:else}
      <form onsubmit={go}>
        {#if step === 'start'}
          <label class="sr" for="circle-name">Name of your group</label>
          <input id="circle-name" class="input" bind:value={circleName} maxlength="60" placeholder="Name your group (optional)" autocomplete="off" enterkeyhint="next" />
        {:else}
          <h1 class="sr">{circle.data.name}</h1>
        {/if}
        <div class="row">
          <label class="sr" for="your-name">Your name</label>
          <input id="your-name" class="input grow" bind:this={input} bind:value={name} maxlength="30" placeholder="Your first name" autocomplete="given-name" enterkeyhint="go" aria-invalid={!!problem && !typed} />
          <button type="button" class="my-figure" aria-expanded={choosing} aria-controls="figures" aria-label="Change your figure, now {nameOfPersona(persona)}" onclick={() => { choosing = !choosing; input?.blur(); }}><Figure look={{ persona }} size={46} {turn} /></button>
        </div>
        {#if choosing}
          <div id="figures"><Choices bind:persona {taken} onpick={() => turn++} /></div>
        {:else if twin}
          <p class="quiet" role="status">There’s already a {twin} here. Add an initial so people can tell you apart.</p>
        {:else}
          <p class="quiet">Tap your figure to change it.</p>
        {/if}
        {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
        <button type="submit" class="btn primary big block" disabled={busy}>{@html icon(step === 'start' ? 'plus' : 'knock')}{step === 'start' ? 'Start the group' : 'Knock'}</button>
        {#if step === 'join'}<p class="quiet centre">{example ? 'This is the example. Nothing is saved.' : 'Anyone with this link can read what’s written inside.'}</p>{#if replay}<a class="link back" href={example ? '?example' : `?room=${room}`}>{@html icon('left')}Only a preview, go back</a>{/if}{:else}<a class="link back" {href}>{@html icon('left')}Back</a>{/if}
      </form>
    {/if}
  </main>
</div>
