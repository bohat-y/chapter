// A circle to try things in. It runs entirely on this device with the same rules as a real
// one: no note leaves it, and reloading puts it back as it was. (Asking for verses does send
// those words to the service that suggests them.)
import { localDay } from '../calendar.js';
import { applyCommand, createState, publicState } from '../../shared/state.js';
import { uuid } from '../session.js';

const KEY = 'example';
const BBQ = 'sample-bbq';

function prepare() {
  const state = createState(true);
  const today = state.topics.find((t) => t.id === 'first-gathering');
  const note = (id) => today.notes.find((n) => n.id === id);
  note('sample-note-1').questionId = 'sample-question-1';
  note('sample-note-2').questionId = 'sample-question-1';
  note('sample-sketch').questionId = 'sample-question-2';
  // Real questions come in every length, so these do too.
  note('sample-question-2').body = 'What is the difference between welcoming someone and agreeing with them, and which of the two do we find harder?';
  note('sample-question-3').body = 'Read Romans 14:1-4 out loud, slowly. Paul writes to people who disagree about food and about holy days, and he does not settle the argument for them first. He asks them to receive one another while it is still open. Think of one disagreement in your own life that is still open. What would it look like to receive that person now, before it is settled, and what are you afraid you would lose if you did?';
  today.notes.push({ id: 'sample-prayer', authorId: 'sample-leah', kind: 'prayer', body: 'For my sister, who starts her new job on Monday.', createdAt: Date.now() - 300000, revision: 1, reactions: { heart: ['sample-mara'], question: [], light: [] }, replies: [] });
  // Not everything is a discussion.
  const saturday = new Date();
  saturday.setDate(saturday.getDate() + ((6 - saturday.getDay() + 7) % 7 || 7));
  state.topics.push({ id: BBQ, title: 'BBQ', date: localDay(saturday), time: '17:00', place: 'Thomas’s house', reading: 'Bring something for the grill', createdAt: Date.now(), attending: { yes: ['sample-mara'], no: ['sample-leah'] }, notes: [
    { id: 'sample-salad', authorId: 'sample-mara', kind: 'thought', body: 'I’ll bring a big salad and lemonade.', createdAt: Date.now() - 3600000, revision: 1, reactions: { heart: [], question: [], light: [] }, replies: [] },
  ] });
  Object.assign(state.members.find((m) => m.id === 'sample-mara'), { tag: 'speaker' });
  Object.assign(state.members.find((m) => m.id === 'sample-jonah'), { tag: 'guest' });
  for (const m of state.members) m.secretHash = KEY;
  return state;
}

export function exampleClient(identity, { onChange, onConnection, onAction }) {
  const you = { id: identity.id, secretHash: KEY };
  const jonah = { id: 'sample-jonah', secretHash: KEY };
  const earlier = new Map(); // note id → previous wordings
  let state = prepare();
  const today = 'first-gathering';
  const find = (id) => state.topics.flatMap((t) => t.notes).find((n) => n.id === id);
  const version = (n) => ({ at: n.editedAt ?? n.createdAt, body: n.body });

  function run(command, who) {
    if (command.type === 'edit-note') earlier.set(command.noteId, [version(find(command.noteId)), ...(earlier.get(command.noteId) ?? [])]);
    state = applyCommand(state, command, who, Date.now(), uuid);
    const next = publicState(state);
    onChange(next);
    if (who !== you) onAction(who.id, command.type);
    return next;
  }
  // The others are here too: one writes while you read, and one answers your first note.
  const others = (delay, command) => setTimeout(() => { try { run(command(), jonah); } catch {} }, delay);
  let answered = false;
  let coming = false;

  return {
    load: async () => onChange(publicState(state)),
    connect() {
      onConnection('online');
      others(5000, () => ({ type: 'add-note', topicId: today, kind: 'thought', questionId: 'sample-question-1', body: 'My brother and I vote differently, and we still cook together every Sunday.' }));
    },
    async command(command) {
      const known = new Set(state.topics.flatMap((t) => t.notes.map((n) => n.id)));
      const next = run(command, you);
      const mine = command.type === 'add-note' && next.topics.flatMap((t) => t.notes.map((n) => ({ ...n, topicId: t.id }))).find((n) => !known.has(n.id));
      if (mine && !answered) {
        answered = true;
        others(1600, () => ({ type: 'reaction', topicId: mine.topicId, noteId: mine.id, reaction: 'heart' }));
      }
      // Once you have said, Jonah makes up his mind too.
      if (command.type === 'attend' && command.topicId === BBQ && !coming) {
        coming = true;
        others(2000, () => ({ type: 'attend', topicId: BBQ, answer: 'yes' }));
      }
      return next;
    },
    memberRequest: async (endpoint, { noteId }) => ({ versions: [version(find(noteId)), ...(earlier.get(noteId) ?? [])] }),
  };
}
