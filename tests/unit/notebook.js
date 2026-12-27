// A notebook to test the rules with. `say` changes it the way somebody's phone does.
import assert from 'node:assert/strict';
import { applyCommand, createState } from '../../shared/state.js';

export const FIRST = 'first-gathering';
const person = (name) => ({ id: `${name.toLowerCase()}-identity-1`, secretHash: `${name}-secret` });
export const [alice, bob, carol] = ['Alice', 'Bob', 'Carol'].map(person);
export const nameOf = (who) => who.id[0].toUpperCase() + who.id.slice(1, who.id.indexOf('-'));

let clock = Date.UTC(2026, 10, 12); // a second goes by with everything that happens
const later = () => (clock += 1000);

export function notebook(...members) {
  let state = createState(false, later());
  let count = 0;
  const book = {
    get state() {
      return state;
    },
    // Everything happens in the first gathering, unless the command names another. New things are
    // called what `id` says, and `id-2`, `id-3` when one command makes several.
    say(who, command, { id = `new-${++count}`, now = later() } = {}) {
      let made = 0;
      const uuid = () => (++made === 1 ? id : `${id}-${made}`);
      state = applyCommand(state, { topicId: FIRST, ...command }, who, now, uuid);
      return state;
    },
    // Refused, for this reason, and nothing has changed.
    refuses(who, command, reason) {
      const before = JSON.stringify(state);
      assert.throws(() => book.say(who, command), reason);
      assert.equal(JSON.stringify(state), before);
    },
    topic: (id = FIRST) => state.topics.find((t) => t.id === id),
    note: (id) => state.topics.flatMap((t) => t.notes).find((n) => n.id === id),
    write(who, body, id, more) {
      book.say(who, { type: 'add-note', body, ...more }, { id });
      return book.note(id);
    },
  };
  for (const who of members) book.say(who, { type: 'join', name: nameOf(who), persona: 'lewis' });
  return book;
}
