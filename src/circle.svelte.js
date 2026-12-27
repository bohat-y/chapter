// Everything the screens know about the group, and everything they can do to it.
import { SvelteMap } from 'svelte/reactivity';
import { roomClient } from './room-client.js';
import { storage, room, identity, moveTo, uuid } from './session.js';
import { dayOf, daysTo, isLong } from './calendar.js';
import { orderedNotes } from '../shared/state.js';
import { GROUPS } from '../shared/handover.js';
import { look, freeChoice } from './people.js';
import { whatsNew } from './news.js';
import { taste, lasts } from './taste.svelte.js';
import { part } from './part.js';

const params = new URLSearchParams(location.search);
// `#me` is for bringing over who you are on another device (handover.js), with or without the code in it.
export const bringing = /^#me(-|$)/.test(location.hash);
export let example = !bringing && params.has('example');
// The bare address is the front door; a circle always has its own link.
export let home = !example && (bringing || !params.has('room'));
// `join=arch` shows the invitation again, also to someone who is already in.
export const replay = params.get('join') === 'arch';

// Circles opened on this device, newest first, so the front door can take you back.
const CIRCLES = 'chapter.circles';
export const myCircles = () => storage.get(CIRCLES, []);
export const forget = (id) =>
  storage.set(
    CIRCLES,
    myCircles().filter((c) => c.room !== id),
  );
export const keepCircles = (list) => storage.set(CIRCLES, list.slice(0, GROUPS));
export const remember = (id, name) => keepCircles([{ room: id, name }, ...myCircles().filter((c) => c.room !== id)]);

const BEGUN = 'chapter.begun'; // the group you just started from within another

const VIEWS = ['plan', 'present', 'map', 'library', 'settings'];
const MOODS = { post: 2000, love: 1900 }; // how long each lasts
// `#settings-bible` is a page within a screen.
const viewOf = (hash) => {
  const [view, page = ''] = hash.slice(1).split('-');
  return VIEWS.includes(view) ? { view, page } : { view: 'room', page: '' };
};

class Circle {
  data = $state.raw(null);
  online = $state(true); // false only once a drop has lasted long enough to mention
  joined = $state(false);
  view = $state(viewOf(location.hash).view);
  page = $state(viewOf(location.hash).page); // within that screen
  swiped = false; // the phone already showed the way back, so don’t animate it again
  topicId = $state(null);
  cameFrom = $state(''); // the screen you opened this gathering from
  notice = $state(null); // { text, action, run }
  moods = new SvelteMap(); // member id → 'post' | 'love' | 'nod' | 'hop', for a moment
  fresh = new SvelteMap(); // note id → true, for notes that arrived while you watched
  onsee; // the room opens a note when you tap "See"
  #clock = $state(''); // now, as HH:MM
  #wish = new SvelteMap(); // gathering id → your answer, until the circle has it
  #before = null;
  #missed = [];
  #active = new SvelteMap(); // member id → when they last did something you saw
  #depth = history.state?.depth ?? 0; // how many steps back lead to the room
  #still = new Map();
  #noticeTimer;
  #offlineTimer;

  members = $derived.by(() =>
    [...(this.data?.members ?? [])].sort(
      (a, b) => (b.id === identity.id) - (a.id === identity.id) || (a.joinedAt ?? 0) - (b.joinedAt ?? 0),
    ),
  );
  me = $derived(this.data?.members.find((m) => m.id === identity.id));
  topics = $derived(
    (this.data?.topics ?? [])
      .filter((t) => !t.deleted)
      .sort((a, b) => dayOf(a).localeCompare(dayOf(b)) || a.createdAt - b.createdAt),
  );
  // Where the notebook opens: today's gathering, else what is on for several days, else the
  // latest one that has happened.
  usual = $derived.by(() => {
    const now = this.topics.filter((t) => !daysTo(t));
    return (
      now.find((t) => !isLong(t)) ?? now.at(-1) ?? this.topics.filter((t) => daysTo(t) < 0).at(-1) ?? this.topics[0]
    );
  });
  topic = $derived(this.topics.find((t) => t.id === this.topicId) ?? this.usual);
  // The page still shows a day gone by and nothing else is planned: time for a new one.
  // (Not right after midnight, when the evening may still be going on.)
  gone = $derived(
    !!this.topic && this.topic.id === this.usual.id && !this.next && daysTo(this.topic) < 0 && this.#clock > '04:00',
  );
  away = $derived(!!this.cameFrom && this.topic?.id !== this.usual?.id); // looking at another one
  hidden = $state.raw([]); // ids of notes you put out of your own sight
  waiting = $state.raw([]); // what you wrote without a connection, sent as soon as there is one
  live = $derived((this.topic?.notes ?? []).filter((n) => !n.deleted && !this.hidden.includes(n.id)));
  questions = $derived(this.live.filter((n) => n.kind === 'question'));
  notes = $derived(orderedNotes(this.live));
  // What can still be put back: your own deleted notes, the ones you hid, and gatherings.
  bin = $derived.by(() => [
    ...(this.data?.topics ?? []).filter((t) => t.deleted).map((topic) => ({ id: topic.id, topic })),
    ...this.topics
      .flatMap((topic) =>
        topic.notes
          .filter((n) =>
            n.deleted ? n.authorId === identity.id && (!n.photoGone || n.body) : this.hidden.includes(n.id),
          )
          .map((note) => ({ id: note.id, topic, note })),
      )
      .reverse(),
  ]);
  // The one to look forward to, while another gathering is on the table.
  next = $derived.by(() => {
    if (!this.topic || daysTo(this.topic) > 0) return null;
    return this.topics.find((t) => daysTo(t) > 0 && daysTo(t) < 22) ?? null;
  });
  // What is on for several days while today's gathering is on the table.
  meanwhile = $derived(
    this.topic && !daysTo(this.topic)
      ? this.topics.filter((t) => isLong(t) && !daysTo(t) && t.id !== this.topic.id)
      : [],
  );
  // Before the day, the page is about who comes. On the day it is about the questions, if
  // there are any, with a reminder of when and where (`later`) until it starts. In something
  // that takes several days you can join on any of them, so there it stays.
  planning = $derived.by(() => {
    const t = this.topic;
    const days = t ? daysTo(t) : -1;
    return days ? days > 0 : !this.questions.length && !isLong(t) && !!(t.time || t.place);
  });
  later = $derived(
    !!this.topic && !daysTo(this.topic) && !this.planning && (this.topic.time > this.#clock || isLong(this.topic)),
  );
  // When each person last wrote or reacted here.
  lately = $derived.by(() => {
    const last = new Map(this.#active);
    const saw = (id, at) => at > (last.get(id) ?? 0) && last.set(id, at);
    for (const n of this.live) {
      saw(n.authorId, n.createdAt);
      for (const r of n.replies ?? []) saw(r.authorId, r.createdAt);
    }
    return last;
  });

  #events = {
    onChange: (next) => this.#receive(next),
    onConnection: (state) => {
      clearTimeout(this.#offlineTimer);
      if (state === 'online') {
        this.online = true;
        this.sendWaiting();
      } else this.#offlineTimer = setTimeout(() => (this.online = false), 2500);
    },
    onAction: (actor) => this.#heard(actor),
  };

  #search = location.search;
  #made = ''; // the circle you are starting
  begun = false; // you just started this one
  arriving = false; // the scene at the door still covers the notebook

  constructor() {
    this.room = room;
    this.begun = storage.get(BEGUN) === room;
    if (this.begun) storage.set(BEGUN, null);
    this.hidden = example ? [] : storage.get('chapter.hidden.' + room, []);
    this.waiting = example ? [] : storage.get('chapter.waiting.' + room, []);
    const tick = () => (this.#clock = new Date().toTimeString().slice(0, 5));
    tick();
    setInterval(tick, 20000);
    this.client = roomClient(room, identity, this.#events);
    addEventListener('popstate', (e) => {
      // Back out of the example to the front door: a different notebook, so start clean.
      if (location.search !== this.#search) return location.reload();
      this.#depth = history.state?.depth ?? 0;
      this.topicId = history.state?.topic ?? null;
      this.cameFrom = history.state?.from ?? '';
      this.swiped = !!e.hasUAVisualTransition;
      Object.assign(this, viewOf(location.hash));
    });
  }

  // Someone did something: their figure shows it, and a line says it.
  #heard(actor) {
    const news = whatsNew(this.#before, this.data, actor, identity.id, (id) =>
      id === identity.id ? 'you' : this.name(id),
    );
    if (!news) return;
    this.#active.set(actor, Date.now());
    if (news.mood) this.stir(actor, news.mood);
    if (!taste.tell) return;
    if (actor === identity.id || !news.did || !this.joined || this.view === 'present') return;
    // Who comes is told only to those looking at that gathering.
    if (news.local && (this.view !== 'room' || news.topicId !== this.topic.id)) return;
    this.#missed.push({ ...news, line: `${this.name(actor)} ${news.did}` });
    this.caughtUp();
  }
  #tell(text, at) {
    if (at.local) this.say(text);
    else this.say(text, 'See', () => this.onsee?.(at));
    this.notice.news = true;
  }
  // Say what others did, but never while you write, read or change a setting, and never over
  // what is said to you ("Undo", "Saved", what went wrong): then it waits and becomes one line.
  caughtUp() {
    if (document.querySelector('dialog[open]') || this.view === 'settings' || (this.notice && !this.notice.news))
      return;
    const missed = this.#missed.splice(0);
    if (missed.length)
      this.#tell(missed.length === 1 ? missed[0].line : `${missed.length} new things meanwhile`, missed.at(-1));
  }

  #receive(next) {
    if (next.name === 'Our circle') next = { ...next, name: 'Our group' }; // what groups nobody named used to be called
    this.#before = this.data;
    if (this.data) {
      const known = new Set(this.data.topics.flatMap((t) => t.notes.map((n) => n.id)));
      for (const t of next.topics)
        for (const n of t.notes)
          if (!known.has(n.id)) {
            this.fresh.set(n.id, true);
            setTimeout(() => this.fresh.delete(n.id), lasts(1200));
          }
    }
    if (this.joined && !example && next.name !== this.data?.name) remember(room, next.name);
    this.data = next;
  }

  async open() {
    await this.client.load();
    const me = this.me;
    if (me && me.name !== 'You' && !replay) {
      await this.client.command({ type: 'join', name: me.name, persona: me.persona });
      this.#enter();
    }
  }
  #enter() {
    this.joined = true;
    if (!example) remember(room, this.data.name);
    if (replay) {
      params.delete('join');
      history.replaceState(
        null,
        '',
        location.pathname + '?' + params.toString().replace(/=(?=&|$)/g, '') + location.hash,
      );
      this.#search = location.search;
    }
    this.client.connect();
  }
  // Straight from its own address, or from the front door without leaving the page.
  async tryExample(reveal = (enter) => enter()) {
    const { exampleClient } = await part(() => import('./example.js'));
    this.data = null;
    this.client = exampleClient(identity, this.#events);
    await this.client.load();
    if (replay) return;
    const persona = identity.name ? identity.persona : freeChoice(this.data.members);
    await this.client.command({ type: 'join', name: identity.name || 'You', persona });
    await reveal(() => {
      if (home) this.#turn('?example');
      this.#enter();
    });
  }
  // `reveal` lets the front door finish its scene before the notebook appears.
  async join(name, persona, reveal = (enter) => enter()) {
    await this.client.command({ type: this.me ? 'profile' : 'join', name, persona });
    Object.assign(identity, { name, persona });
    storage.set('chapter.identity', identity);
    await reveal(() => this.#enter());
  }
  // Trying again after a dropped connection carries on with the same one.
  async #found() {
    if (this.#made) return this.#made;
    const id = uuid().replaceAll('-', '').slice(0, 32);
    const response = await fetch('/api/rooms/' + id, { method: 'PUT' }).catch(() => null);
    if (!response?.ok)
      throw new Error((await response?.json().catch(() => ({})))?.error || 'Couldn’t start a group. Try again.');
    return (this.#made = id);
  }
  // Creates a circle and goes there without leaving the page.
  async start(name, persona, circleName, reveal) {
    if (!this.#made) {
      const id = await this.#found();
      moveTo(id);
      this.room = id;
      this.hidden = [];
      this.waiting = [];
      this.data = null;
      this.client = roomClient(id, identity, this.#events);
    }
    await this.client.load();
    await this.join(name, persona, async (enter) => {
      if (circleName) await this.command({ type: 'rename-circle', name: circleName });
      await reveal(() => {
        this.#turn('?room=' + this.#made);
        this.#made = ''; // the next one is another group
        this.begun = true;
        enter();
      });
    });
  }
  // Into a group where you have a seat already, from the front door and without leaving the page.
  async arrive(id, reveal) {
    moveTo(id);
    this.room = id;
    this.hidden = storage.get('chapter.hidden.' + id, []);
    this.waiting = storage.get('chapter.waiting.' + id, []) ?? [];
    this.client = roomClient(id, identity, this.#events);
    await this.client.load();
    if (!this.me) throw new Error('No seat here.');
    await this.client.command({ type: 'join', name: this.me.name, persona: this.me.persona });
    await reveal(() => {
      history.replaceState(null, '', location.pathname + '?room=' + id);
      this.#search = location.search;
      home = false;
      this.#enter();
    });
  }
  // The groups you can switch to. In the example those are examples too, and then your own.
  others() {
    const own = myCircles()
      .filter((c) => example || c.room !== this.room)
      .map((c) => ({ ...c, href: '?room=' + c.room }));
    return { here: example ? this.client.others() : own, own: example ? own : [] };
  }
  // Another group of the example, without leaving the page.
  visit(id) {
    const next = this.client.visit(id, this.me);
    this.hush();
    this.#missed = [];
    for (const kept of [this.fresh, this.moods, this.#wish, this.#active]) kept.clear();
    this.hidden = [];
    this.waiting = [];
    this.#before = null;
    Object.assign(this, { data: next, topicId: null, cameFrom: '', view: 'room', page: '', swiped: false });
    this.#depth = 0;
    history.pushState(this.#step(), '', location.pathname + location.search);
    scrollTo(0, 0);
  }
  // A new group with you in it, as who you are here.
  async found(name) {
    if (example) return this.visit(this.client.create(name));
    const id = await this.#found();
    const client = roomClient(id, identity, { onChange() {} });
    const { persona, image } = this.me;
    await client.command({ type: 'join', name: this.called, persona, image });
    await client.command({ type: 'rename-circle', name });
    remember(id, name);
    storage.set(BEGUN, id);
    this.#made = '';
    location.href = '?room=' + id;
  }
  // The address changes with the notebook, so Back leads out again.
  #turn(search) {
    history.pushState(null, '', search);
    this.#search = location.search;
    example = search === '?example';
    home = false;
  }

  command(command, patience) {
    return this.client.command(command, patience);
  }
  // A new note, with an id of its own. Without a connection it waits here, also through a
  // reload, and goes out by itself; the server adds the same id only once.
  async note(command) {
    try {
      return await this.command(command, 8000);
    } catch (error) {
      if (!error.offline) throw error;
      this.#wait([...this.waiting, command]);
      this.#later();
      return null;
    }
  }
  #sending = false;
  #again;
  #wait(list) {
    this.waiting = list;
    if (!example) storage.set('chapter.waiting.' + this.room, list.length ? list : null);
  }
  #later() {
    clearTimeout(this.#again);
    this.#again = setTimeout(() => this.sendWaiting(), 6000);
  }
  dropWaiting(id) {
    this.#wait(this.waiting.filter((n) => n.id !== id));
  }
  async sendWaiting(retry = '') {
    if (this.#sending) return;
    this.#sending = true;
    for (const { problem, ...note } of this.waiting.filter((n) => !n.problem || n.id === retry)) {
      try {
        // The question may be gone by now; the thought is still worth keeping.
        const there = this.data?.topics.some((t) => t.notes.some((q) => q.id === note.questionId && !q.deleted));
        await this.command({ ...note, questionId: there ? note.questionId : undefined });
        this.dropWaiting(note.id);
      } catch (error) {
        if (error.offline || /too quickly/i.test(error.message)) {
          this.#later();
          break;
        }
        this.#wait(this.waiting.map((n) => (n.id === note.id ? { ...note, problem: error.message } : n)));
      }
    }
    this.#sending = false;
  }
  // You, as the others see you. Shown at once and saved behind it; quick changes become one.
  #self = null;
  #saving = null;
  be(changes) {
    this.#self = {
      name: this.called,
      persona: this.me.persona,
      image: this.me.image ?? '',
      tag: this.me.tag ?? null,
      ...this.#self,
      ...changes,
    };
    return (this.#saving ??= (async () => {
      let ok = true;
      while (this.#self) {
        const next = this.#self;
        ok = await this.attempt(() => this.command({ type: 'profile', ...next }));
        if (ok) {
          this.say('Saved');
          Object.assign(identity, { name: next.name, persona: next.persona });
          storage.set('chapter.identity', identity);
        }
        if (this.#self === next) this.#self = null;
      }
      this.#saving = null;
      return !!ok;
    })());
  }
  // For anything about the gathering on screen.
  here(command) {
    return this.command({ topicId: this.topic.id, ...command });
  }
  // Try something; on failure say why instead of throwing.
  async attempt(run) {
    try {
      return (await run()) ?? true;
    } catch (error) {
      this.say(error.message);
      return false;
    }
  }

  // 'yes', 'no', or '' while they haven't said.
  answer(topic, id = identity.id) {
    if (id === identity.id && this.#wish.has(topic.id)) return this.#wish.get(topic.id) ?? '';
    return topic.attending?.yes.includes(id) ? 'yes' : topic.attending?.no.includes(id) ? 'no' : '';
  }
  // Everyone by answer: { yes, no, open }.
  attendance(topic) {
    const by = { yes: [], no: [], open: [] };
    for (const m of this.members) by[this.answer(topic, m.id) || 'open'].push(m);
    return by;
  }
  // Shown at once and saved behind it. Tapping again before that is done keeps the last answer.
  async attend(topicId, answer) {
    // Pressing your answer again only confirms it; taking it back is its own button.
    if ((answer ?? '') === this.answer(this.topics.find((t) => t.id === topicId))) return;
    const waiting = this.#wish.has(topicId);
    this.#wish.set(topicId, answer);
    if (answer === 'yes') this.stir(identity.id, 'hop');
    if (waiting) return;
    let sent;
    try {
      do {
        sent = this.#wish.get(topicId);
        await this.command({ type: 'attend', topicId, answer: sent });
      } while (this.#wish.get(topicId) !== sent);
    } catch (error) {
      this.say(
        error.message.startsWith('No connection')
          ? 'No connection, so your answer isn’t saved. Try again in a moment.'
          : error.message,
      );
    }
    this.#wish.delete(topicId);
  }

  person(id) {
    return this.data?.members.find((m) => m.id === id) ?? this.data?.past?.find((m) => m.id === id);
  }
  look(id) {
    return look(this.person(id));
  }
  name(id) {
    return id === identity.id
      ? 'You'
      : this.person(id)?.name === 'You'
        ? 'Guest'
        : (this.person(id)?.name ?? 'Someone who left');
  }
  // What the others call you; in your own notes you are simply "You".
  get called() {
    return this.me?.name ?? 'You';
  }
  role(id) {
    return { speaker: 'Speaker', guest: 'Guest' }[this.person(id)?.tag] ?? '';
  }
  hide(id, yes) {
    this.hidden = [...this.hidden.filter((x) => x !== id), ...(yes ? [id] : [])];
    if (!example) storage.set('chapter.hidden.' + this.room, this.hidden);
  }
  mine(note) {
    return note.authorId === identity.id;
  }
  stir(id, mood) {
    this.moods.set(id, '');
    requestAnimationFrame(() => {
      this.moods.set(id, mood);
      clearTimeout(this.#still.get(id));
      this.#still.set(
        id,
        setTimeout(() => this.moods.delete(id), lasts(MOODS[mood] ?? 1100)),
      );
    });
  }

  say(text, action, run) {
    clearTimeout(this.#noticeTimer);
    this.notice = { text, action, run };
    const away = () => {
      // Not from under someone who is about to press its button.
      if (document.querySelector('.notice:focus-within')) this.#noticeTimer = setTimeout(away, 1000);
      else {
        this.notice = null;
        this.caughtUp();
      }
    };
    this.#noticeTimer = setTimeout(away, action === 'See' ? 4500 : action ? 6000 : 3200);
  }
  hush() {
    clearTimeout(this.#noticeTimer);
    this.notice = null;
    setTimeout(() => this.caughtUp(), 300);
  }

  // Screens live in the address, so the phone's Back button works.
  go(view, page = '', beside = false) {
    if (view === this.view && page === this.page) return;
    if (view === 'room' && this.#depth) return history.go(-this.#depth);
    const within = view === this.view;
    // Back up to where you came from, unless you arrived here by a link.
    if (((within && !page) || (view === 'settings' && this.view === 'map')) && this.#depth > 1) return history.back();
    const inSettings = this.view === 'settings' && ['map', 'present'].includes(view); // a phone opens these from there
    const deeper = within ? !!page && !this.page && !beside : this.view === 'room' || inSettings;
    if (deeper) this.#depth++;
    history[deeper ? 'pushState' : 'replaceState'](
      this.#step(),
      '',
      view === 'room' ? location.pathname + location.search : '#' + view + (page && '-' + page),
    );
    this.swiped = false;
    Object.assign(this, { view, page });
    if (!within) scrollTo(0, 0);
  }
  #step = () => ({ depth: this.#depth, topic: this.topicId, from: this.cameFrom });
  // Another gathering is a step of its own, so Back returns to where you opened it.
  openTopic(id) {
    if (id === this.topic.id) return this.view === 'room' ? scrollTo(0, 0) : this.go('room');
    this.topicId = id;
    this.cameFrom = this.view;
    this.#depth = 0;
    history.pushState(this.#step(), '', location.pathname + location.search);
    this.swiped = false;
    Object.assign(this, { view: 'room', page: '' });
    scrollTo(0, 0);
  }
}

export const circle = new Circle();
export { identity, storage, room };

// The address to share. `pnpm dev:phone` swaps localhost for this computer's network address.
function address() {
  const lan = typeof __NETWORK_ADDRESSES__ !== 'undefined' ? __NETWORK_ADDRESSES__[0] : '';
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const origin = local && lan ? `${location.protocol}//${lan}:${location.port}` : location.origin;
  return origin + location.pathname;
}
export const shareLink = () => `${address()}?room=${room}`;
// After the #, so that the code is never sent along when the page is asked for.
export const handoverLink = (code) => `${address()}#me-${code}`;
