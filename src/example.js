// Groups to try things in. They run entirely on this device with the same rules as real
// ones: no note leaves it, and reloading puts everything back as it was. (Asking for verses does send
// those words to the service that suggests them.)
import { localDay } from './calendar.js';
import { applyCommand, createState, publicState } from '../shared/state.js';
import { uuid } from './session.js';

const KEY = 'example';
const BBQ = 'sample-bbq';
const WEEK = 'sample-prayer-week';

function prepare() {
  const state = createState(true);
  const today = state.topics.find((t) => t.id === 'first-gathering');
  const note = (id) => today.notes.find((n) => n.id === id);
  note('sample-note-1').questionId = 'sample-question-1';
  note('sample-note-2').questionId = 'sample-question-1';
  note('sample-sketch').questionId = 'sample-question-2';
  // Real questions come in every length, so these do too.
  note('sample-question-2').body =
    'What is the difference between welcoming someone and agreeing with them, and which of the two do we find harder?';
  note('sample-question-3').body =
    'Read Romans 14:1-4 out loud, slowly. Paul writes to people who disagree about food and about holy days, and he does not settle the argument for them first. He asks them to receive one another while it is still open. Think of one disagreement in your own life that is still open. What would it look like to receive that person now, before it is settled, and what are you afraid you would lose if you did?';
  today.notes.push({
    id: 'sample-prayer',
    authorId: 'sample-leah',
    kind: 'prayer',
    body: 'For my sister, who starts her new job on Monday.',
    createdAt: Date.now() - 300000,
    revision: 1,
    reactions: { heart: ['sample-mara'], question: [], light: [] },
    replies: [],
  });
  // Not everything is a discussion.
  const saturday = new Date();
  saturday.setDate(saturday.getDate() + ((6 - saturday.getDay() + 7) % 7 || 7));
  state.topics.push({
    id: BBQ,
    title: 'BBQ',
    date: localDay(saturday),
    time: '17:00',
    place: 'Thomas’s house',
    reading: 'Bring something for the grill',
    createdAt: Date.now(),
    attending: { yes: ['sample-mara'], no: ['sample-leah'] },
    notes: [
      {
        id: 'sample-salad',
        authorId: 'sample-mara',
        kind: 'thought',
        body: 'I’ll bring a big salad and lemonade.',
        createdAt: Date.now() - 3600000,
        revision: 1,
        reactions: { heart: [], question: [], light: [] },
        replies: [],
      },
    ],
  });
  // And some things take a whole week. It begins on the Monday after the BBQ.
  const from = new Date(saturday),
    until = new Date(saturday);
  from.setDate(from.getDate() + 2);
  until.setDate(until.getDate() + 8);
  state.topics.push({
    id: WEEK,
    title: 'Week of prayer',
    date: localDay(from),
    until: localDay(until),
    time: '07:00',
    place: '',
    reading: 'Ten quiet minutes, wherever you are',
    createdAt: Date.now(),
    attending: { yes: ['sample-leah', 'sample-mara'], no: [] },
    notes: [
      {
        id: 'sample-prayer-week-1',
        authorId: 'sample-leah',
        kind: 'prayer',
        body: 'Each day one of us picks what we pray for. I’ll take Monday: our neighbours.',
        createdAt: Date.now() - 7200000,
        revision: 1,
        reactions: { heart: ['sample-mara'], question: [], light: [] },
        replies: [],
      },
    ],
  });
  Object.assign(
    state.members.find((m) => m.id === 'sample-mara'),
    { tag: 'speaker' },
  );
  Object.assign(
    state.members.find((m) => m.id === 'sample-jonah'),
    { tag: 'guest' },
  );
  for (const m of state.members) m.secretHash = KEY;
  return state;
}

// A second group, so that there is somewhere to switch to. Nobody in it looks like you.
function neighbours(yours) {
  const state = createState();
  const day = (by) => {
    const d = new Date();
    d.setDate(d.getDate() + by);
    return localDay(d);
  };
  const ago = (days, minutes) => Date.now() - days * 86400000 - minutes * 60000;
  const note = (id, authorId, kind, body, createdAt, more) => ({
    id,
    authorId,
    kind,
    body,
    createdAt,
    revision: 1,
    reactions: { heart: [], question: [], light: [] },
    replies: [],
    ...more,
  });
  const who = (id, name, persona, spare) => ({
    id,
    name,
    persona: persona === yours ? spare : persona,
    sample: true,
    secretHash: KEY,
  });
  return Object.assign(state, {
    name: 'Neighbours',
    members: [
      who('neighbour-ruth', 'Ruth', 'corrie', 'mary'),
      who('neighbour-daniel', 'Daniel', 'augustine', 'chesterton'),
    ],
    topics: [
      {
        id: 'sample-psalm',
        title: 'Psalm 23, slowly',
        date: day(-2),
        createdAt: ago(2, 0),
        notes: [
          note('sample-psalm-1', 'neighbour-ruth', 'question', 'Which line do you need most this week?', ago(2, 90)),
          note(
            'sample-psalm-2',
            'neighbour-daniel',
            'thought',
            '“He restores my soul.” I always read past it, as if the restoring were up to me.',
            ago(2, 70),
            { questionId: 'sample-psalm-1', reactions: { heart: ['neighbour-ruth'], question: [], light: [] } },
          ),
          note(
            'sample-psalm-3',
            'neighbour-ruth',
            'prayer',
            'For the family who just moved in at number 12.',
            ago(2, 40),
          ),
        ],
      },
      {
        id: 'sample-soup',
        title: 'Soup night',
        date: day(4),
        time: '18:30',
        place: 'Ruth’s kitchen',
        createdAt: ago(1, 0),
        attending: { yes: ['neighbour-ruth'], no: [] },
        notes: [],
      },
    ],
  });
}

const FRIEND = { thursday: 'sample-jonah', neighbours: 'neighbour-ruth' }; // who answers you there

export function exampleClient(identity, { onChange, onConnection, onAction }) {
  const you = { id: identity.id, secretHash: KEY };
  const earlier = new Map(); // note id → previous wordings
  const groups = new Map([
    ['thursday', prepare()],
    ['neighbours', null],
  ]);
  let here = 'thursday';
  const today = 'first-gathering';
  const all = (id = here) => groups.get(id).topics.flatMap((t) => t.notes);
  const find = (id) => all().find((n) => n.id === id);
  const version = (n) => ({ at: n.editedAt ?? n.createdAt, body: n.body });

  function run(command, who = you, group = here) {
    if (command.type === 'edit-note')
      earlier.set(command.noteId, [version(find(command.noteId)), ...(earlier.get(command.noteId) ?? [])]);
    groups.set(group, applyCommand(groups.get(group), command, who, Date.now(), uuid));
    const next = publicState(groups.get(group));
    if (group !== here) return next; // it happened while you were in another one
    onChange(next);
    if (who !== you) onAction(who.id, command.type);
    return next;
  }
  // The others are here too: one writes while you read, and one answers your first note.
  const others = (delay, command, group = here) =>
    FRIEND[group] &&
    setTimeout(() => {
      try {
        run(command(), { id: FRIEND[group], secretHash: KEY }, group);
      } catch {}
    }, delay);
  const answered = new Set(); // the groups where they did
  let coming = false;

  return {
    load: async () => onChange(publicState(groups.get(here))),
    others: () =>
      [...groups].filter(([id]) => id !== here).map(([id, group]) => ({ room: id, name: group?.name ?? 'Neighbours' })),
    // Open another one, as who you are in this one.
    visit(id, { name, persona, image }) {
      let group = groups.get(id) ?? neighbours(persona);
      if (!group.members.some((m) => m.id === you.id))
        group = applyCommand(group, { type: 'join', name, persona, image }, you, Date.now(), uuid);
      groups.set(id, group);
      here = id;
      return publicState(groups.get(id));
    },
    create(name) {
      const id = uuid();
      const group = createState();
      group.topics[0].id = uuid(); // every new group calls it the same, and drafts are kept by it
      groups.set(id, { ...group, name });
      return id;
    },
    connect() {
      onConnection('online');
      others(5000, () => ({
        type: 'add-note',
        topicId: today,
        kind: 'thought',
        questionId: 'sample-question-1',
        body: 'My brother and I vote differently, and we still cook together every Sunday.',
      }));
    },
    async command(command) {
      const known = new Set(all().map((n) => n.id));
      const next = run(command);
      const mine =
        command.type === 'add-note' &&
        next.topics.flatMap((t) => t.notes.map((n) => ({ ...n, topicId: t.id }))).find((n) => !known.has(n.id));
      if (mine && !answered.has(here)) {
        answered.add(here);
        others(1600, () => ({ type: 'reaction', topicId: mine.topicId, noteId: mine.id, reaction: 'heart' }));
      }
      // Once you have said, Jonah makes up his mind too.
      if (command.type === 'attend' && command.topicId === BBQ && !coming) {
        coming = true;
        others(2000, () => ({ type: 'attend', topicId: BBQ, answer: 'yes' }));
      }
      return next;
    },
    memberRequest: async (endpoint, { noteId }) => ({
      versions: [version(find(noteId)), ...(earlier.get(noteId) ?? [])],
    }),
  };
}
