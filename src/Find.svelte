<script module>
  let left = null; // the search you left by opening one of its notes, so Back finds it again
</script>

<script>
  // Any gathering by its name, place or month, and any note: by its words, by who wrote it, or
  // by what it is.
  import { circle } from './circle.svelte.js';
  import { icon } from './icons.js';
  import { textOf } from './content.js';
  import { dayOf, fmt } from './calendar.js';
  import Bust from './Bust.svelte';
  import Day from './Day.svelte';
  let { active = $bindable(false) } = $props();

  const back = left && Date.now() - left.at < 120000 ? left : null;
  left = null;
  let words = $state(back?.words ?? '');
  let which = $state(back?.which ?? '');
  let field = $state();
  if (back) active = true;

  const WHICH = [
    ['mine', 'Mine'],
    ['question', 'Questions'],
    ['prayer', 'Prayers'],
  ];
  const MOST = 50;
  // One letter in, one letter out, so places in the folded text are places in the real one.
  const fold = (text) => Array.from(text, (c) => c.normalize('NFD').toLowerCase()[0]).join('');
  const terms = $derived(fold(words).split(/\s+/).filter(Boolean));

  // The part of a text around the first match, cut into pieces that match and pieces that don't.
  function around(text) {
    const letters = Array.from(text),
      folded = fold(text);
    const hits = letters.map(() => false);
    for (const t of terms)
      for (let i = folded.indexOf(t); i >= 0; i = folded.indexOf(t, i + 1)) hits.fill(true, i, i + t.length);
    letters.forEach((c, i) => c === ' ' && hits[i - 1] && hits[i + 1] && (hits[i] = true)); // words side by side are one mark
    const first = Math.max(0, hits.indexOf(true));
    let from = first > 50 ? folded.lastIndexOf(' ', first - 30) + 1 : 0;
    const pieces = [];
    for (let i = from; i < Math.min(letters.length, from + 150); i++) {
      if (pieces.at(-1)?.hit !== hits[i]) pieces.push({ text: '', hit: hits[i] });
      pieces.at(-1).text += letters[i];
    }
    if (from) pieces.unshift({ text: '…' });
    if (letters.length > from + 150) pieces.push({ text: '…' });
    return pieces;
  }
  const all = $derived(
    circle.topics
      .flatMap((topic) =>
        topic.notes.filter((n) => !n.deleted && !circle.hidden.includes(n.id)).map((note) => ({ topic, note })),
      )
      .sort((a, b) => b.note.createdAt - a.note.createdAt),
  );
  const found = $derived.by(() => {
    if (!terms.length && !which) return [];
    const list = [];
    for (const { topic, note } of all) {
      if (which === 'mine' ? !circle.mine(note) : which && note.kind !== which) continue;
      const texts = [textOf(note), ...(note.replies ?? []).map((r) => r.body)];
      const has = (text) => terms.some((t) => fold(text).includes(t));
      const everything = fold(
        [...texts, circle.name(note.authorId), circle.person(note.authorId)?.name, topic.title].join(' '),
      );
      if (!terms.every((t) => everything.includes(t))) continue;
      const text = texts.find(has) ?? texts[0];
      list.push({
        topic,
        note,
        text: text || (note.kind === 'image' ? 'A photo' : 'A sketch'),
        reply: texts.indexOf(text) > 0,
      });
    }
    return list;
  });

  const gatherings = $derived(
    !terms.length || which
      ? []
      : circle.topics
          .filter((t) =>
            terms.every((w) =>
              fold(
                [t.title, t.place, fmt(dayOf(t), { day: 'numeric', month: 'long', year: 'numeric' })].join(' '),
              ).includes(w),
            ),
          )
          .reverse(),
  );
  const count = (n, one) => n && `${n} ${one}${n === 1 ? '' : 's'}`;

  function open({ topic, note }) {
    left = { words, which, at: Date.now() };
    if (note) circle.onsee?.({ topicId: topic.id, noteId: note.id });
    else circle.openTopic(topic.id);
  }
  function stop() {
    words = which = '';
    active = false;
    field.blur();
  }
</script>

<search class="find">
  <div class="find-bar">
    {@html icon('search')}
    <input
      bind:this={field}
      bind:value={words}
      type="search"
      name="q"
      class="input"
      placeholder="Search gatherings and notes"
      aria-label="Search gatherings and notes"
      autocomplete="off"
      autocorrect="off"
      spellcheck="false"
      enterkeyhint="search"
      onfocus={() => (active = true)}
      onkeydown={(e) =>
        e.key === 'Escape'
          ? (e.preventDefault(), stop())
          : e.key === 'Enter' && !e.isComposing && e.currentTarget.blur()}
    />
    {#if active}<button type="button" class="btn small ghost" onclick={stop}>Cancel</button>{/if}
  </div>
  {#if active}
    <div class="find-which" role="group" aria-label="Show only">
      {#each WHICH as [id, name]}<button
          type="button"
          class="chip"
          aria-pressed={which === id}
          onclick={() => (which = which === id ? '' : id)}
        >
          {name}
        </button>{/each}
    </div>
  {/if}
</search>

{#if active}
  <p class="quiet find-count" role="status">
    {!terms.length && !which
      ? 'Type a word, a name, a verse or a month.'
      : !found.length && !gatherings.length
        ? 'Nothing found.'
        : `${[count(gatherings.length, 'gathering'), count(found.length, 'note')].filter(Boolean).join(', ')}${found.length > MOST ? `, the newest ${MOST} are shown` : ''}`}
  </p>
  {#if gatherings.length}
    <ul class="gathers">
      {#each gatherings as t (t.id)}<li class="gather">
          <button type="button" class="gather-open" onclick={() => open({ topic: t })}>
            <Day topic={t} /><span class="gather-body">
              <b>{t.title}</b><small>
                {fmt(dayOf(t), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </small>
            </span>
          </button>
        </li>{/each}
    </ul>
  {/if}
  <ul class="finds">
    {#each found.slice(0, MOST) as f (f.note.id)}
      <li>
        <button type="button" onclick={() => open(f)}>
          <Bust look={circle.look(f.note.authorId)} size={36} />
          <span>
            <small>
              <b>{circle.name(f.note.authorId)}</b>{f.reply
                ? ', in a reply'
                : f.note.kind === 'question'
                  ? ' asked'
                  : f.note.kind === 'prayer'
                    ? ', prayer'
                    : ''}
            </small><span class="find-text">
              {#each around(f.text) as p}{#if p.hit}<mark>{p.text}</mark>{:else}{p.text}{/if}{/each}
            </span><small>
              {f.topic.title}, {fmt(dayOf(f.topic), { day: 'numeric', month: 'short', year: 'numeric' })}
            </small>
          </span>
        </button>
      </li>
    {/each}
  </ul>
{/if}
