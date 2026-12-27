import assert from 'node:assert/strict';
import test from 'node:test';
import { LIMITS, publicState } from '../../shared/state.js';
import { FIRST, alice, bob, carol, notebook } from './notebook.js';

test('nobody can be somebody else, and keys are not shown to anyone', () => {
  const book = notebook(alice);
  assert.equal(book.state.members[0].secretHash, alice.secretHash);
  assert.equal(publicState(book.state).members[0].secretHash, undefined);
  book.refuses({ ...alice, secretHash: 'wrong' }, { type: 'join', name: 'Imposter' }, /another participant/);
  book.refuses({ ...alice, secretHash: 'wrong' }, { type: 'add-note', body: 'Hello' }, /rejoin/);
  book.refuses(bob, { type: 'add-note', body: 'Hello' }, /rejoin/);
});

test('joining twice is joining once', () => {
  const book = notebook(alice);
  book.say(alice, { type: 'join', name: 'Another name' });
  assert.deepEqual(
    book.state.members.map((m) => m.name),
    ['Alice'],
  );
});

test('you come in with the figure you chose', () => {
  const book = notebook();
  book.say(alice, { type: 'join', name: 'Alice', persona: 'augustine' });
  book.say(bob, { type: 'join', name: 'Bob', persona: 'nobody we know' });
  assert.deepEqual(
    book.state.members.map((m) => m.persona),
    ['augustine', 'lewis'],
  );
});

test('without a name or a proper key nobody comes in', () => {
  const book = notebook();
  book.refuses(alice, { type: 'join', name: '  ' }, /1–30 characters/);
  book.refuses(alice, { type: 'join', name: 'x'.repeat(31) }, /1–30 characters/);
  for (const who of [undefined, {}, { ...alice, id: 'short' }, { ...alice, id: 'no spaces here' }, { id: alice.id }]) {
    book.refuses(who, { type: 'join', name: 'Alice' }, /rejoin/);
  }
});

test('a group has room for so many people', () => {
  const book = notebook();
  const people = Array.from({ length: LIMITS.members }, (_, i) => ({ id: `person-number-${i}`, secretHash: 'x' }));
  for (const who of people) book.say(who, { type: 'join', name: 'Somebody' });
  book.refuses(alice, { type: 'join', name: 'Alice' }, /24-member limit/);
  book.say(people[0], { type: 'join', name: 'Somebody' }); // who is in stays in
  assert.equal(book.state.members.length, 24);
});

test('you can change your name, your figure and your photo', () => {
  const photo = 'data:image/jpeg;base64,AAAA';
  const book = notebook(alice, bob);
  const me = () => book.state.members[0];
  book.say(alice, { type: 'profile', name: 'Ally', persona: 'peter', tag: 'speaker', image: photo });
  assert.deepEqual([me().name, me().persona, me().tag, me().image], ['Ally', 'peter', 'speaker', photo]);
  book.say(alice, { type: 'profile', name: 'Ally', persona: 'nobody we know' });
  assert.deepEqual([me().persona, me().tag, me().image], ['peter', 'speaker', photo], 'the rest stays');
  book.say(alice, { type: 'profile', name: 'Ally', tag: '', image: '' });
  assert.deepEqual([me().tag, me().image], [undefined, undefined]);
  assert.equal(book.state.members[1].name, 'Bob');
  book.refuses(alice, { type: 'profile', name: 'Ally', image: 'https://example.com/me.png' }, /could not be used/);
  book.refuses(alice, { type: 'profile', name: 'Ally', image: photo + 'A'.repeat(24_000) }, /too large/);
});

test('the group has a name, and can leave the world map and come back', () => {
  const book = notebook(alice);
  assert.equal(book.say(alice, { type: 'rename-circle', name: 'Thursday evening' }).name, 'Thursday evening');
  assert.equal(book.say(alice, { type: 'world-map', shown: false }).offMap, true);
  assert.equal(book.say(alice, { type: 'world-map', shown: true }).offMap, undefined);
});

test('what it does not know, it refuses', () => {
  const book = notebook(alice);
  book.refuses(alice, { type: 'make-coffee' }, /Unknown action/);
  book.refuses(alice, { type: undefined }, /Invalid action/);
});

// Bob writes on a phone and, as somebody else, on a computer. Then the computer becomes the phone.
test('two seats become one: notes, replies, hearts, answers and ideas go along', () => {
  const [phone, computer] = [bob, carol];
  const book = notebook(phone, computer, alice);
  book.write(phone, 'From the phone', 'one');
  const two = book.write(computer, 'From the computer', 'two');
  book.write(alice, 'From Alice', 'three');
  book.say(computer, { type: 'reaction', noteId: 'three', reaction: 'heart' });
  book.say(phone, { type: 'reaction', noteId: 'three', reaction: 'heart' });
  book.say(computer, { type: 'reply', noteId: 'one', body: 'And this' });
  book.say(computer, { type: 'attend', answer: 'no' });
  book.say(computer, { type: 'save-theme', title: 'Rest' });
  book.say(computer, { type: 'move-note', noteId: 'two', index: 0 });
  const before = book.state.topics[0].notes;
  book.say(computer, { type: 'hand-over', to: phone });

  assert.deepEqual(
    book.state.members.map((m) => m.id),
    [phone.id, alice.id],
  );
  assert.equal(book.state.members[0].name, 'Bob', 'the phone keeps its name');
  assert.deepEqual(
    book.state.topics[0].notes.map((n) => n.authorId),
    [phone.id, phone.id, alice.id],
  );
  assert.deepEqual(book.note('three').reactions.heart, [phone.id]);
  assert.equal(book.note('one').replies[0].authorId, phone.id);
  assert.deepEqual(book.topic().attending, { yes: [], no: [phone.id] });
  assert.equal(book.state.themes[0].authorId, phone.id);
  assert.equal(book.state.arrangedBy, phone.id);
  assert.equal(before[1].authorId, computer.id, 'the state from before is not touched');

  book.say(phone, { type: 'edit-note', noteId: 'two', revision: two.revision, body: 'Edited on the phone' });
  assert.equal(book.note('two').body, 'Edited on the phone');
  book.refuses(computer, { type: 'add-note', body: 'x' }, /rejoin/);
});

test('with two answers for one evening, the one you gave as who you are now counts', () => {
  const book = notebook(alice, bob);
  book.say(bob, { type: 'attend', answer: 'no' });
  book.say(alice, { type: 'attend', answer: 'yes' });
  book.say(bob, { type: 'hand-over', to: alice });
  assert.deepEqual(book.topic(FIRST).attending, { yes: [alice.id], no: [] });
});

test('where only this device was, the seat goes along with its name', () => {
  const book = notebook(alice);
  book.say(alice, { type: 'hand-over', to: bob });
  assert.deepEqual(
    book.state.members.map(({ id, name, secretHash }) => [id, name, secretHash]),
    [[bob.id, 'Alice', bob.secretHash]],
  );
});

test('nobody can put their notes on somebody else, or take a seat that is not theirs', () => {
  const book = notebook(alice, bob);
  book.refuses(bob, { type: 'hand-over', to: { ...alice, secretHash: 'guess' } }, /another participant/);
  book.refuses({ ...bob, secretHash: 'guess' }, { type: 'hand-over', to: alice }, /rejoin/);
  book.refuses(bob, { type: 'hand-over', to: { id: carol.id } }, /rejoin/);
  book.refuses(bob, { type: 'hand-over', to: bob }, /rejoin/);
  book.refuses(bob, { type: 'hand-over' }, /rejoin/);
});
