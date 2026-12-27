// What you can do with a note, from its card or when it is open.
import { circle } from './circle.svelte.js';
import { textOf } from './content.js';

const topicOf = (note) => circle.topics.find((t) => t.notes.some((n) => n.id === note.id))?.id;
const kindOf = (note) =>
  ({ question: 'Question', prayer: 'Prayer', sketch: 'Sketch', image: 'Photo' })[note.kind] ?? 'Note';

export async function remove(note) {
  const topicId = topicOf(note),
    noteId = note.id;
  if (!(await circle.attempt(() => circle.command({ type: 'delete-note', topicId, noteId })))) return false;
  circle.say(`${kindOf(note)} deleted`, 'Undo', () =>
    circle.attempt(() => circle.command({ type: 'restore-note', topicId, noteId })),
  );
  return true;
}
export function hide(note) {
  circle.hide(note.id, true);
  circle.say('Hidden for you. The others still see it.', 'Undo', () => circle.hide(note.id, false));
}
export const keepForLater = (note) =>
  circle.attempt(async () => {
    await circle.command({
      type: 'save-theme',
      topicId: topicOf(note),
      noteId: note.id,
      title: (textOf(note) || 'A sketch to come back to').slice(0, 160),
    });
    circle.say('Saved in Gatherings, under Ideas for later');
  });
export async function copyText(note) {
  try {
    await navigator.clipboard.writeText(textOf(note));
    circle.say('Copied');
  } catch {
    circle.say('Couldn’t copy');
  }
}
