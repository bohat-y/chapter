export const PERSONAS = [
  'lewis',
  'chesterton',
  'augustine',
  'peter',
  'francis',
  'monica',
  'perpetua',
  'dorothy',
  'corrie',
  'mary',
];
export const PERSONA_NAMES = {
  lewis: 'C. S. Lewis',
  chesterton: 'G. K. Chesterton',
  augustine: 'Augustine',
  peter: 'Peter',
  francis: 'Francis',
  monica: 'Monica',
  perpetua: 'Perpetua',
  dorothy: 'Dorothy Sayers',
  corrie: 'Corrie ten Boom',
  mary: 'Mary',
};
export const REACTIONS = ['heart', 'question', 'light'];
export const LIMITS = {
  notes: 200,
  members: 24,
  topics: 200,
  roomBytes: 1_800_000,
  photos: 200,
  photosAnHour: 20,
  photoDays: 30,
};
// One shared sequence: newest first until a note is deliberately placed.
export const orderedNotes = (notes) =>
  notes
    .filter((n) => !n.deleted && n.kind !== 'question')
    .sort(
      (a, b) =>
        (a.order ?? -Infinity) - (b.order ?? -Infinity) || b.createdAt - a.createdAt || a.id.localeCompare(b.id),
    );
// Horizontal placement is independent of reading order. Normalized columns retain
// their left/right position across two- and three-column screens; phones keep it too.
const validColumn = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
function vacantColumn(notes, count) {
  const sizes = Array(count).fill(0);
  for (const n of notes)
    if (!n.deleted && n.kind !== 'question' && validColumn(n.column)) sizes[Math.round(n.column * (count - 1))]++;
  return sizes.indexOf(Math.min(...sizes)) / (count - 1);
}
export class CommandError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const fail = (message, status) => {
  throw new CommandError(message, status);
};
const text = (value, max, required = true) => {
  if (typeof value !== 'string') return required ? fail('Please enter some text.') : '';
  const s = value.trim();
  if ((required && !s) || s.length > max) fail(`Please use ${required ? '1–' : 'at most '}${max} characters.`);
  return s;
};
// Gatherings are planned by calendar day, written as YYYY-MM-DD.
export const isoDay = (time) => new Date(time).toISOString().slice(0, 10);
const day = (value) =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    ? value
    : fail('Please choose a date.');
const clock = (value) =>
  !value
    ? ''
    : typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
      ? value
      : fail('Please choose a time.');
const addDays = (value, n) => new Date(Date.parse(`${value}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
// The last day of something that takes several, like a week of prayer: { until }, or nothing.
const LONGEST = 31;
const lasting = (command, first) => {
  if (!command.until || command.until === first) return {};
  const until = day(command.until);
  if (until < first) fail('The last day comes before the first.');
  if (until > addDays(first, LONGEST - 1)) fail(`Please choose at most ${LONGEST} days.`);
  return { until };
};
// Optional details of a gathering: when, where, and what to read beforehand.
const details = (command) => ({
  time: clock(command.time),
  place: text(command.place ?? '', 80, false),
  reading: text(command.reading ?? '', 120, false),
});
export function safeUrl(value) {
  if (!value) return '';
  try {
    const u = new URL(value);
    if (!['https:', 'http:'].includes(u.protocol)) return '';
    return u.href;
  } catch {
    return '';
  }
}
// A participant's own photo, shrunk client-side to a small square and stored inline
// as a data URL so everyone in the group sees it without a separate media store.
export function avatarImage(value) {
  if (typeof value !== 'string' || !value) return '';
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value))
    fail('That photo could not be used. Try a PNG, JPEG or WebP.');
  if (value.length > 24000) fail('That photo is too large — try a smaller crop.');
  return value;
}
export const isPhoto = (value) =>
  typeof value === 'string' &&
  value.length <= 250000 &&
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
// The server keeps photos apart (worker/photos.js) and only names them here. It never takes such a name from anyone.
export const PHOTO_REF = /^photo:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?::(\d{1,5})x(\d{1,5}))?$/;
const photo = (value) =>
  isPhoto(value) || (typeof value === 'string' && PHOTO_REF.test(value))
    ? value
    : fail('Please choose a smaller image.');
export function normalizeDrawing(value) {
  if (!Array.isArray(value) || value.length > 100) fail('This sketch has too many strokes.');
  let total = 0;
  const strokes = value.map((s) => {
    if (!s || !Array.isArray(s.points) || s.points.length < 1 || s.points.length > 2000) fail('Invalid sketch stroke.');
    total += s.points.length;
    if (total > 8000) fail('This sketch is too large. Try a simpler drawing.');
    return {
      color: ['#293d35', '#8e4145', '#8b9365', '#a58255'].includes(s.color) ? s.color : '#293d35',
      width: s.width === 5 ? 5 : 2.5,
      points: s.points.map((p) => {
        if (
          !Array.isArray(p) ||
          p.length !== 2 ||
          !p.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1)
        )
          fail('Invalid drawing coordinates.');
        return p.map((n) => Math.round(n * 10000) / 10000);
      }),
    };
  });
  if (!total) fail('Draw something before saving.');
  return strokes;
}
function circles() {
  return [0.39, 0.61].map((cx) => ({
    color: '#293d35',
    width: 2.5,
    points: Array.from({ length: 80 }, (_, i) => {
      const t = (i / 79) * Math.PI * 2;
      return [cx + Math.cos(t) * 0.2, 0.5 + Math.sin(t) * 0.37];
    }),
  }));
}
export function createState(sample = false, now = Date.now()) {
  const state = {
    version: 1,
    revision: 0,
    name: sample ? 'Thursday group' : 'Our group',
    createdAt: now,
    members: [],
    topics: [],
    themes: [],
  };
  const topic = {
    id: 'first-gathering',
    title: sample ? 'Faith & belonging' : 'First gathering',
    date: isoDay(now),
    createdAt: now,
    notes: [],
  };
  state.topics.push(topic);
  if (!sample) return state;
  const week = 7 * 86400000;
  state.members = [
    { id: 'sample-mara', name: 'Mara', persona: 'chesterton', sample: true },
    { id: 'sample-leah', name: 'Leah', persona: 'augustine', sample: true },
    { id: 'sample-jonah', name: 'Jonah', persona: 'peter', sample: true },
  ];
  const note = (id, authorId, kind, body, extra = {}) => ({
    id,
    authorId,
    kind,
    body,
    createdAt: now - 600000,
    revision: 1,
    reactions: { heart: [], question: [], light: [] },
    replies: [],
    ...extra,
  });
  topic.notes = [
    note('sample-question-1', 'sample-mara', 'question', 'Can we disagree and still belong?'),
    note('sample-question-2', 'sample-leah', 'question', 'What is the difference between welcome and agreement?'),
    note('sample-question-3', 'sample-jonah', 'question', 'Which questions are worth leaving open?'),
    note(
      'sample-note-1',
      'sample-mara',
      'thought',
      'Understanding is not the same as agreeing. There is room to listen before we decide.',
      { createdAt: now - 1860000, reactions: { heart: ['sample-leah', 'sample-jonah'], question: [], light: [] } },
    ),
    note(
      'sample-note-2',
      'sample-leah',
      'thought',
      'Paul puts it plainly in Romans 12:18 — as far as it depends on us.',
      {
        createdAt: now - 1140000,
        replies: [
          {
            id: 'sample-reply',
            authorId: 'sample-mara',
            body: 'And Ephesians 4:2-3 says how: humility, patience, bearing with one another.',
            createdAt: now - 900000,
          },
        ],
      },
    ),
    note('sample-sketch', 'sample-jonah', 'sketch', 'Some things overlap. Some things remain distinct.', {
      createdAt: now - 480000,
      drawing: circles(),
      sketchLabels: true,
    }),
  ];
  state.topics.unshift({
    id: 'sample-past',
    title: 'Hope in hard seasons',
    date: isoDay(now - 2 * week),
    createdAt: now - 2 * week,
    notes: [
      note('sample-past-1', 'sample-jonah', 'thought', 'Psalm 42 keeps arguing with itself, and that felt honest.', {
        createdAt: now - 2 * week,
      }),
      note('sample-past-2', 'sample-leah', 'question', 'Is hope a feeling or a decision?', {
        createdAt: now - 2 * week,
      }),
    ],
  });
  state.topics.push({
    id: 'sample-next',
    title: 'Doubt & certainty',
    date: isoDay(now + week),
    createdAt: now,
    notes: [note('sample-next-1', 'sample-mara', 'question', 'What would Thomas say to us? (John 20:24-29)')],
  });
  state.themes = [
    {
      id: 'sample-theme',
      title: 'Doubt & certainty',
      status: 'planned',
      createdAt: now,
      authorId: 'sample-mara',
      topicId: 'sample-next',
      noteId: null,
    },
    {
      id: 'sample-idea-1',
      title: 'Forgiveness that costs something',
      status: 'suggested',
      createdAt: now,
      authorId: 'sample-leah',
      topicId: null,
      noteId: null,
    },
    {
      id: 'sample-idea-2',
      title: 'The Psalms of lament',
      status: 'suggested',
      createdAt: now,
      authorId: 'sample-jonah',
      topicId: null,
      noteId: null,
    },
  ];
  return state;
}
// Who can come depends on the day, so on another day everyone is asked again.
function moveTo(topic, date) {
  if (topic.date !== date) delete topic.attending;
  if (topic.until)
    topic.until = addDays(date, Math.round((Date.parse(topic.until) - Date.parse(topic.date)) / 86400000)); // as long as it was
  topic.date = date;
}
// A gathering out of an exported notebook. Notes keep their ids, so importing the same file
// again adds nothing twice. A file proves nothing about who wrote what: only your own notes
// stay yours, and everyone else becomes a name from the past that nobody can sign in as
// (the ":" cannot occur in a member's id).
function importGathering(state, command, identity, now, uuid) {
  const wrong = () => fail('This file is not a Chapter notebook.');
  const id = (value) => (typeof value === 'string' && /^(past:)?[a-zA-Z0-9-]{4,80}$/.test(value) ? value : wrong());
  const at = (value) => (Number.isFinite(value) && value > 0 ? Math.min(value, now) : wrong());
  const list = (value) => (value === undefined ? [] : Array.isArray(value) ? value : wrong());
  const from = command.gathering;
  if (!from || !Array.isArray(from.notes)) wrong();
  const names = new Map(
    list(command.people)
      .slice(0, 300)
      .map((p) => [p?.id, p]),
  );
  const who = (value) => {
    if (value === identity.id) return value;
    const past = 'past:' + id(value).replace('past:', '');
    state.past ??= [];
    if (!state.past.some((p) => p.id === past)) {
      if (state.past.length >= 200) fail('Too many people to import.');
      const p = names.get(value);
      state.past.push({
        id: past,
        name: text(p?.name, 30, false) || 'Someone',
        persona: PERSONAS.includes(p?.persona) ? p.persona : 'lewis',
      });
    }
    return past;
  };
  const created = at(from.createdAt),
    source = `${id(from.id)}:${from.createdAt}`;
  let t = state.topics.find((x) => x.source === source || `${x.id}:${x.createdAt}` === source);
  if (t) {
    t.deleted = false;
    delete t.deletedAt;
  } else {
    if (state.topics.length >= LIMITS.topics) fail('This group has reached its gathering limit.');
    t = {
      id: uuid(),
      source,
      title: text(from.title, 100),
      date: day(from.date ?? isoDay(created)),
      ...lasting(from, from.date ?? isoDay(created)),
      ...details(from),
      createdAt: created,
      notes: [],
    };
    if ([2, 3].includes(from.noteColumns)) t.noteColumns = from.noteColumns;
    state.topics.push(t);
  }
  // Anywhere in the group, deleted ones too: a note's earlier versions are kept under its id.
  const known = new Set(state.topics.flatMap((x) => x.notes.map((n) => n.id)));
  for (const n of [...from.notes].sort((a, b) => (b?.kind === 'question') - (a?.kind === 'question'))) {
    if (known.has(id(n?.id)) || n.deleted) continue;
    if (!n.id.includes('-')) wrong(); // so that no note is called "constructor"
    if (t.notes.filter((x) => !x.deleted).length >= LIMITS.notes) fail('This gathering has too many notes to import.');
    const kind = ['thought', 'question', 'sketch', 'reference', 'image', 'prayer'].includes(n.kind)
      ? n.kind
      : 'thought';
    const note = {
      id: n.id,
      authorId: who(n.authorId),
      kind,
      body: text(n.body, 4000, !['sketch', 'reference', 'image'].includes(kind)),
      createdAt: at(n.createdAt),
      revision: 1,
      reactions: {},
      replies: [],
    };
    for (const r of REACTIONS) note.reactions[r] = [...new Set(list(n.reactions?.[r]).slice(0, 50).map(who))];
    note.replies = list(n.replies)
      .slice(0, 100)
      .map((r) => ({ id: uuid(), authorId: who(r?.authorId), body: text(r?.body, 2000), createdAt: at(r?.createdAt) }));
    if (n.editedAt) note.editedAt = at(n.editedAt);
    if (kind !== 'question' && t.notes.some((q) => q.id === n.questionId && q.kind === 'question'))
      note.questionId = n.questionId;
    if (kind === 'sketch') {
      note.drawing = normalizeDrawing(n.drawing);
      if (n.sketchLabels === true) note.sketchLabels = true;
    }
    if (kind === 'reference') {
      note.reference = text(n.reference, 180);
      note.url = safeUrl(n.url);
    }
    if (kind === 'image') note.image = photo(n.image);
    if (t.source && Number.isInteger(n.order)) note.order = n.order;
    if (t.source && validColumn(n.column)) note.column = n.column;
    known.add(n.id);
    t.notes.push(note);
  }
}
export function publicState(state) {
  return { ...state, members: state.members.map(({ secretHash, ...m }) => m) };
}
export function applyCommand(original, command, identity, now = Date.now(), uuid = () => crypto.randomUUID()) {
  if (!command || typeof command.type !== 'string') fail('Invalid action.');
  if (
    !identity ||
    typeof identity.id !== 'string' ||
    !/^[a-zA-Z0-9-]{12,80}$/.test(identity.id) ||
    !identity.secretHash
  )
    fail('Please rejoin the gathering.', 403);
  const state = structuredClone(original);
  let member = state.members.find((m) => m.id === identity.id);
  if (command.type === 'join') {
    if (member && member.secretHash !== identity.secretHash) fail('This identity belongs to another participant.', 403);
    if (!member) {
      if (state.members.length >= LIMITS.members) fail('This group has reached its 24-member limit.');
      member = {
        id: identity.id,
        name: text(command.name, 30),
        persona: PERSONAS.includes(command.persona) ? command.persona : 'lewis',
        secretHash: identity.secretHash,
        joinedAt: now,
      };
      if (['guest', 'speaker'].includes(command.tag)) member.tag = command.tag;
      if ('image' in command) {
        const img = avatarImage(command.image);
        if (img) member.image = img;
      }
      state.members.push(member);
    }
  } else {
    if (!member || member.secretHash !== identity.secretHash) fail('Please rejoin the gathering.', 403);
    const topic = () =>
      state.topics.find((t) => t.id === command.topicId) || fail('This gathering could not be found.');
    const findNote = () =>
      topic().notes.find((n) => n.id === command.noteId && !n.deleted) || fail('This contribution could not be found.');
    const ownNote = () => {
      const n = findNote();
      if (n.authorId !== identity.id) fail('You can only edit your own contributions.', 403);
      return n;
    };
    switch (command.type) {
      case 'profile':
        member.name = text(command.name, 30);
        member.persona = PERSONAS.includes(command.persona) ? command.persona : member.persona;
        if ('tag' in command) {
          if (['guest', 'speaker'].includes(command.tag)) member.tag = command.tag;
          else delete member.tag;
        }
        if ('image' in command) {
          const img = avatarImage(command.image);
          if (img) member.image = img;
          else delete member.image;
        }
        break;
      case 'rename-circle':
        state.name = text(command.name, 60);
        break;
      // The world map counts groups by country. Any member can take the group off it, for everyone.
      case 'world-map':
        if (command.shown === false) state.offMap = true;
        else delete state.offMap;
        break;
      case 'create-topic': {
        // "Every week" plans a short run of gatherings at once (up to 12).
        const first = command.date === undefined ? isoDay(now) : day(command.date),
          long = lasting(command, first),
          title = text(command.title, 100),
          extra = { ...long, ...details(command) };
        const weeks = long.until ? 1 : Math.min(12, Math.max(1, Number.isInteger(command.weeks) ? command.weeks : 1));
        if (state.topics.length + weeks > LIMITS.topics) fail('This group has reached its gathering limit.');
        const ids = Array.from({ length: weeks }, () => uuid());
        ids.forEach((id, i) =>
          state.topics.push({
            id,
            title,
            date: addDays(first, 7 * i),
            ...extra,
            ...(weeks > 1 ? { series: { id: ids[0], n: i + 1, of: weeks } } : {}),
            createdAt: now,
            notes: [],
          }),
        );
        break;
      }
      case 'rename-topic':
        topic().title = text(command.title, 100);
        break;
      case 'reschedule-topic':
        moveTo(topic(), day(command.date));
        break;
      case 'update-topic': {
        const t = topic(),
          next = { title: text(command.title, 100), date: day(command.date), ...details(command) };
        moveTo(t, next.date);
        if ('until' in command) {
          delete t.until;
          Object.assign(next, lasting(command, next.date));
        }
        Object.assign(t, next);
        break;
      }
      // Coming, can't, or no answer yet. It names the answer instead of flipping it, so
      // saying it twice (two taps, a retry, a second phone) changes nothing.
      case 'attend': {
        const t = topic();
        if (![null, 'yes', 'no'].includes(command.answer)) fail('Please say whether you are coming.');
        const { yes, no } = t.attending ?? { yes: [], no: [] };
        if (command.answer && { yes, no }[command.answer].includes(identity.id)) break;
        const next = { yes: yes.filter((id) => id !== identity.id), no: no.filter((id) => id !== identity.id) };
        if (command.answer) next[command.answer].push(identity.id);
        if (next.yes.length || next.no.length) t.attending = next;
        else delete t.attending;
        break;
      }
      // Cancelling hides a gathering (and its notes) but can be undone.
      case 'delete-topic': {
        const t = topic();
        if (state.topics.filter((x) => !x.deleted).length <= 1) fail('A group needs at least one gathering.');
        t.deleted = true;
        t.deletedAt = now;
        break;
      }
      case 'restore-topic': {
        const t = topic();
        t.deleted = false;
        delete t.deletedAt;
        break;
      }
      case 'add-note': {
        // A note written without a connection is sent again until it arrives. It brings its own id, so it is only added once.
        if (command.id !== undefined) {
          if (typeof command.id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(command.id))
            fail('Invalid note.');
          const same = state.topics.flatMap((x) => x.notes).find((x) => x.id === command.id);
          if (same) {
            if (same.authorId !== identity.id) fail('Invalid note.');
            break;
          }
        }
        const t = topic();
        if (t.notes.filter((n) => !n.deleted).length >= LIMITS.notes)
          fail('Start another gathering to keep the notebook comfortable.');
        const kind = ['thought', 'question', 'sketch', 'reference', 'image', 'prayer'].includes(command.kind)
          ? command.kind
          : 'thought';
        const n = {
          id: command.id ?? uuid(),
          authorId: identity.id,
          kind,
          body: text(command.body, 4000, !['sketch', 'reference', 'image'].includes(kind)),
          createdAt: now,
          revision: 1,
          reactions: { heart: [], question: [], light: [] },
          replies: [],
        };
        // A note can answer one of this gathering's questions.
        if (command.questionId) {
          if (
            kind === 'question' ||
            kind === 'prayer' ||
            !t.notes.some((q) => q.id === command.questionId && q.kind === 'question' && !q.deleted)
          )
            fail('That question could not be found.');
          n.questionId = command.questionId;
        }
        // New notes always arrive at the top, preserving the existing relative order.
        const placed = t.notes.filter((x) => !x.deleted && x.kind !== 'question' && Number.isInteger(x.order));
        if (kind !== 'question' && placed.length) n.order = Math.min(...placed.map((x) => x.order)) - 1;
        if (kind !== 'question' && t.noteColumns) n.column = vacantColumn(t.notes, t.noteColumns);
        if (kind === 'sketch') n.drawing = normalizeDrawing(command.drawing);
        if (kind === 'reference') {
          n.reference = text(command.reference, 180);
          n.url = safeUrl(command.url);
        }
        if (kind === 'image') n.image = photo(command.image);
        t.notes.push(n);
        break;
      }
      case 'edit-note': {
        const n = ownNote();
        if (command.revision !== n.revision)
          fail('This note changed in another window. Reopen it before editing.', 409);
        n.body = text(command.body, 4000, !['sketch', 'reference', 'image'].includes(n.kind));
        n.revision++;
        n.editedAt = now;
        break;
      }
      case 'delete-note': {
        const n = ownNote();
        n.deleted = true;
        n.deletedAt = now;
        n.revision++;
        break;
      }
      case 'restore-note': {
        const n = topic().notes.find((n) => n.id === command.noteId && n.authorId === identity.id);
        if (!n) fail('Contribution not found.');
        n.deleted = false;
        delete n.deletedAt;
        n.revision++;
        break;
      }
      case 'reaction': {
        const n = findNote();
        if (!REACTIONS.includes(command.reaction)) fail('Unknown reaction.');
        const people = n.reactions[command.reaction];
        const i = people.indexOf(identity.id);
        if (i < 0) people.push(identity.id);
        else people.splice(i, 1);
        break;
      }
      // Anchor a move to a note, so a concurrent insertion does not shift the intended destination.
      case 'move-note': {
        const t = topic(),
          n = findNote();
        if (n.kind === 'question') fail('Questions keep their own order.');
        if (Object.hasOwn(command, 'column')) {
          if (![2, 3].includes(command.columnCount) || !validColumn(command.column))
            fail('Choose a column on the notebook.');
          // The first spatial move freezes the currently visible columns. Later
          // clients may only initialize unplaced notes, never overwrite other moves.
          if (command.placements !== undefined) {
            if (!Array.isArray(command.placements) || command.placements.length > LIMITS.notes)
              fail('Invalid note positions.');
            const ids = new Set();
            for (const p of command.placements) {
              if (!p || typeof p.id !== 'string' || ids.has(p.id) || !validColumn(p.column))
                fail('Invalid note positions.');
              ids.add(p.id);
              const other = t.notes.find((x) => x.id === p.id && !x.deleted && x.kind !== 'question');
              if (other && !validColumn(other.column)) other.column = p.column;
            }
          }
          t.noteColumns = command.columnCount;
          for (const other of orderedNotes(t.notes))
            if (!validColumn(other.column)) other.column = vacantColumn(t.notes, t.noteColumns);
          const anchor = t.notes.find((x) => x.id === command.beforeId && !x.deleted);
          if (
            anchor &&
            Math.round(anchor.column * (t.noteColumns - 1)) !== Math.round(command.column * (t.noteColumns - 1))
          )
            fail('That note moved to another column. Please try again.', 409);
          n.column = command.column;
        }
        const list = orderedNotes(t.notes).filter((x) => x !== n);
        const to = Object.hasOwn(command, 'beforeId')
          ? command.beforeId === null
            ? list.length
            : list.findIndex((x) => x.id === command.beforeId)
          : Number.isInteger(command.index)
            ? Math.min(Math.max(command.index, 0), list.length)
            : -1;
        if (to < 0) fail('That position changed. Please move the note again.', 409);
        list.splice(to, 0, n);
        list.forEach((x, i) => {
          x.order = i;
        });
        state.arrangedBy = identity.id;
        break;
      }
      case 'reply': {
        const n = findNote();
        if (n.replies.length >= 100) fail('This thread is full. Start a new thought.');
        n.replies.push({ id: uuid(), authorId: identity.id, body: text(command.body, 2000), createdAt: now });
        break;
      }
      case 'save-theme': {
        if (state.themes.length >= 100) fail('There are already 100 future themes.');
        const n = command.noteId ? findNote() : null;
        if (n && state.themes.some((t) => t.noteId === n.id)) fail('This contribution is already saved for later.');
        state.themes.push({
          id: uuid(),
          title: text(command.title || n?.body?.slice(0, 120), 160),
          status: 'suggested',
          createdAt: now,
          authorId: identity.id,
          topicId: command.topicId || null,
          noteId: n?.id || null,
        });
        break;
      }
      case 'theme-status': {
        const theme = state.themes.find((t) => t.id === command.themeId);
        if (!theme) fail('Theme not found.');
        if (!['suggested', 'planned', 'discussed'].includes(command.status)) fail('Unknown theme status.');
        theme.status = command.status;
        break;
      }
      // An idea becomes a dated gathering.
      case 'schedule-theme': {
        const theme = state.themes.find((t) => t.id === command.themeId) || fail('This idea could not be found.');
        if (state.topics.length >= LIMITS.topics) fail('This group has reached its gathering limit.');
        const id = uuid();
        state.topics.push({ id, title: theme.title.slice(0, 100), date: day(command.date), createdAt: now, notes: [] });
        theme.status = 'planned';
        theme.topicId = id;
        break;
      }
      case 'delete-theme': {
        const i = state.themes.findIndex((t) => t.id === command.themeId);
        if (i < 0) fail('This idea could not be found.');
        state.themes.splice(i, 1);
        break;
      }
      case 'import-gathering':
        importGathering(state, command, identity, now, uuid);
        break;
      // You were somebody else on this device until you brought over who you are on another one: two seats
      // become one, and what was written from either is yours. The server has checked both.
      case 'hand-over': {
        const { id, secretHash } = command.to ?? {};
        if (!secretHash || id === identity.id) fail('Please rejoin the gathering.', 403);
        const other = state.members.find((m) => m.id === id);
        if (other && other.secretHash !== secretHash) fail('This identity belongs to another participant.', 403);
        if (other) state.members.splice(state.members.indexOf(member), 1);
        else Object.assign(member, { id, secretHash });
        const moved = (who) => (who === identity.id ? id : who),
          once = (list) => [...new Set(list.map(moved))];
        for (const t of state.topics) {
          // Two answers for one evening: the one given as who you are now counts.
          if (t.attending) {
            const { yes, no } = t.attending,
              answered = [...yes, ...no].includes(id),
              left = (list) => (answered ? list.filter((who) => who !== identity.id) : list.map(moved));
            t.attending = { yes: left(yes), no: left(no) };
          }
          for (const n of t.notes) {
            n.authorId = moved(n.authorId);
            for (const r of Object.keys(n.reactions ?? {})) n.reactions[r] = once(n.reactions[r]);
            for (const r of n.replies ?? []) r.authorId = moved(r.authorId);
          }
        }
        for (const t of state.themes) t.authorId = moved(t.authorId);
        if (state.arrangedBy) state.arrangedBy = moved(state.arrangedBy);
        break;
      }
      default:
        fail('Unknown action.');
    }
  }
  state.updatedAt = now;
  state.revision++;
  if (new TextEncoder().encode(JSON.stringify(state)).byteLength > LIMITS.roomBytes)
    fail('This group is full. Export the notebook and start a new group.');
  return state;
}
