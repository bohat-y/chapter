<script>
  // Settings, in a book: a page of buttons, and one page for each thing. On a phone you turn
  // from one to the other; on a wide screen they lie open side by side. Whatever you change
  // is kept at once, so there is nothing to save.
  import { onMount, tick, untrack } from 'svelte';
  import { cubicInOut } from 'svelte/easing';
  import { VERSIONS, preferredVersion } from '../bible.js';
  import { circle, example, identity, room, storage } from '../circle.svelte.js';
  import { icon } from '../icons.js';
  import { SIZES, calm, lasts, speedName, taste } from '../taste.svelte.js';
  import { Transfer } from './transfer.svelte.js';
  import Figure from '../Figure.svelte';
  import Groups from '../Groups.svelte';
  import About from './About.svelte';
  import Bible from './Bible.svelte';
  import Bin from './Bin.svelte';
  import Devices from './Devices.svelte';
  import Feed from './Feed.svelte';
  import Group from './Group.svelte';
  import Help from './Help.svelte';
  import Look from './Look.svelte';
  import Notebook from './Notebook.svelte';
  import Reading from './Reading.svelte';
  import You from './You.svelte';
  let { wide, onperson, oninvite } = $props();

  // In the order of the book: a later page turns over an earlier one.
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

  // What more than one page needs, or what goes on while you look at another.
  const look = $derived(circle.look(identity.id));
  let hop = $state(0);
  let version = $state(preferredVersion());
  const transfer = new Transfer();
  const feedKey = `chapter.feed.${room}.${identity.id}`;
  let feed = $state(storage.get(feedKey, ''));
  const keepFeed = (link) => storage.set(feedKey, (feed = link));

  const textSize = $derived(taste.size === 'normal' ? '' : `${SIZES.find(([id]) => id === taste.size)[1]} text`);
  const drawnAs = $derived(taste.people === 'low' ? 'Low poly' : 'Ink');
  const pace = $derived(taste.quiet || taste.speed === 1 ? '' : `, ${speedName(taste.speed)}`);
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
        ['reading', textSize],
        ['bible', VERSIONS[version].short],
        ['motion', drawnAs + pace],
        ...(example ? [] : [['device', '']]),
      ],
    ],
    ['Chapter', [...(wide ? [] : [['map', '']]), ['help', ''], ['about', BUILD.version]]],
  ]);

  // ---- Turning pages
  let shown = $state(untrack(() => page)); // the page under the contents, until those lie over it again
  let contents = $state();
  let leaf = $state();
  let from = null;
  let back = $state(false);
  const still = () => calm() || circle.swiped;
  const open = (e, to) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    from = e.currentTarget;
    circle.go('settings', to, wide);
  };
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
  // On a wide screen the page before turns away, or the one before it comes back.
  const turn = (node, { on }) => {
    const plays = wide && on && !calm();
    return {
      duration: plays ? lasts(620) : 0,
      easing: cubicInOut,
      css: (t) => `z-index: 2; transform: rotateY(${(1 - t) * -92}deg); --dusk: ${(1 - t) * 0.55}`,
    };
  };
  onMount(() => {
    const title = wide || !page ? contents?.querySelector('h1') : leaf?.querySelector('h2');
    title?.focus({ preventScroll: true });
  });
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
{#snippet place(to, [sign, title])}
  <li>
    <a
      class="way"
      href="#{to}"
      onclick={(e) => {
        e.preventDefault();
        circle.go(to);
      }}
    >
      <span class="way-sign">{@html icon(sign)}</span><b>{title}</b>{@html icon('right')}
    </a>
  </li>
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
        {#if wide}
          <button type="button" class="round" aria-label="Back to the notes" onclick={() => circle.go('room')}>
            {@html icon('left')}
          </button>
        {/if}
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
          {#each lines as [to, value] (to)}
            {#if PLACES[to]}
              {@render place(to, PLACES[to])}
            {:else}
              {@render way(to, value)}
            {/if}
          {/each}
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
              {#if !wide}
                <button type="button" class="round" aria-label="Back to Settings" onclick={() => circle.go('settings')}>
                  {@html icon('left')}
                </button>
              {/if}
              <h2 id="leaf-{shown}" tabindex="-1">{TITLES[shown]}</h2>
            </header>
            {#if shown === 'you'}
              <You {wide} bind:hop />
            {:else if shown === 'groups'}
              <div class="folio-body"><Groups /></div>
            {:else if shown === 'group'}
              <Group {device} {onperson} {oninvite} onyou={(e) => open(e, 'you')} />
            {:else if shown === 'notebook'}
              <Notebook {transfer} />
            {:else if shown === 'bin'}
              <Bin />
            {:else if shown === 'feed'}
              <Feed link={feed} onlink={keepFeed} />
            {:else if shown === 'reading'}
              <Reading />
            {:else if shown === 'bible'}
              <Bible bind:version />
            {:else if shown === 'motion'}
              <Look {wide} {device} />
            {:else if shown === 'device'}
              <Devices {wide} />
            {:else if shown === 'help'}
              <Help {wide} {device} build={BUILD} />
            {:else if shown === 'about'}
              <About build={BUILD} />
            {/if}
          </section>
        {/if}
      {/key}
    </div>
  </div>
</div>
