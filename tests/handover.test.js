import test from 'node:test';
import assert from 'node:assert/strict';
import { sound, tidy, spaced, LETTERS } from '../shared/handover.js';
import { createState, applyCommand } from '../shared/state.js';

const phone = { id: 'phone-identity-1', secretHash: 'a' },
  computer = { id: 'computer-identity-1', secretHash: 'b' },
  anna = { id: 'anna-identity-1', secretHash: 'c' };
function group() {
  let s = createState();
  const T = s.topics[0].id,
    say = (who, command) => (s = applyCommand(s, command, who));
  for (const [who, name] of [
    [phone, 'Bo'],
    [computer, 'Bo K'],
    [anna, 'Anna'],
  ])
    say(who, { type: 'join', name });
  say(phone, { type: 'add-note', topicId: T, body: 'From the phone' });
  say(computer, { type: 'add-note', topicId: T, body: 'From the computer' });
  say(anna, { type: 'add-note', topicId: T, body: 'From Anna' });
  const [one, two, three] = s.topics[0].notes;
  for (const who of [phone, computer]) say(who, { type: 'reaction', topicId: T, noteId: three.id, reaction: 'heart' });
  say(computer, { type: 'reply', topicId: T, noteId: one.id, body: 'And also' });
  say(computer, { type: 'attend', topicId: T, answer: 'no' });
  say(computer, { type: 'save-theme', title: 'Later' });
  return { s, T, one, two, three, say };
}

test('two seats become one, and everything written from either is yours', () => {
  const { s, T, one, two, three } = group();
  const next = applyCommand(s, { type: 'hand-over', to: phone }, computer),
    t = next.topics[0];
  assert.deepEqual(
    next.members.map((m) => m.name),
    ['Bo', 'Anna'],
  );
  assert.ok(!JSON.stringify(next).includes(computer.id));
  assert.deepEqual(
    t.notes.map((n) => n.authorId),
    [phone.id, phone.id, anna.id],
  );
  assert.deepEqual(t.notes.find((n) => n.id === three.id).reactions.heart, [phone.id]);
  assert.equal(t.notes.find((n) => n.id === one.id).replies[0].authorId, phone.id);
  assert.deepEqual(t.attending, { yes: [], no: [phone.id] });
  assert.equal(next.themes[0].authorId, phone.id);
  const edited = applyCommand(
    next,
    { type: 'edit-note', topicId: T, noteId: two.id, revision: two.revision, body: 'Edited on the phone' },
    phone,
  );
  assert.equal(edited.topics[0].notes[1].body, 'Edited on the phone');
  assert.throws(() => applyCommand(next, { type: 'add-note', topicId: T, body: 'x' }, computer), /rejoin/);
});
test('the answer you gave as who you are now counts', () => {
  const { say, T } = group();
  say(phone, { type: 'attend', topicId: T, answer: 'yes' });
  assert.deepEqual(say(computer, { type: 'hand-over', to: phone }).topics[0].attending, { yes: [phone.id], no: [] });
});
test('in a group where only this device was, the seat goes along with its name', () => {
  let s = applyCommand(createState(), { type: 'join', name: 'Bo K' }, computer);
  s = applyCommand(s, { type: 'hand-over', to: phone }, computer);
  assert.deepEqual(
    s.members.map(({ id, name, secretHash }) => [id, name, secretHash]),
    [[phone.id, 'Bo K', 'a']],
  );
});
test('nobody can put their notes on somebody else, or take a seat that is not theirs', () => {
  const { s } = group();
  assert.throws(
    () => applyCommand(s, { type: 'hand-over', to: { ...anna, secretHash: 'guess' } }, computer),
    /another participant/,
  );
  assert.throws(
    () => applyCommand(s, { type: 'hand-over', to: phone }, { ...computer, secretHash: 'guess' }),
    /rejoin/,
  );
  assert.throws(() => applyCommand(s, { type: 'hand-over', to: { id: 'someone-new-123' } }, computer), /rejoin/);
  assert.throws(() => applyCommand(s, { type: 'hand-over', to: computer }, computer), /rejoin/);
});
test('a code reads the same however it is typed', () => {
  assert.equal(tidy(' kmpt-7x4r '), 'KMPT7X4R');
  assert.equal(tidy('KMPT 7X4R 999'), 'KMPT7X4R');
  assert.equal(tidy(undefined), '');
  assert.equal(spaced('KMPT7X4R'), 'KMPT 7X4R');
  assert.equal(spaced('KMPT'), 'KMPT');
  assert.equal(new Set(LETTERS).size, 29);
});
test('only what is known goes along', () => {
  const who = { id: 'phone-identity-1', token: 't'.repeat(72), name: ' Bo ', persona: 'peter' };
  const good = sound({
    ...who,
    extra: 'x',
    image: 'javascript:alert(1)',
    groups: [{ room: 'friday-evening', name: 'Friday', more: 1 }, { room: '../x' }, null],
    marks: {
      'friday-evening': {
        'note-1': [
          { start: 0, end: 4, color: 'gold', x: 1 },
          { start: 4, end: 2, color: 'gold' },
          { start: 0, end: 1, color: 'red;' },
        ],
        __proto__x: [{ start: 0, end: 4, color: 'gold' }],
      },
      'empty-one': {},
    },
    hidden: { 'friday-evening': ['note-2', 7] },
    feeds: {
      'friday-evening': `https://a.example/api/feeds/${'a'.repeat(64)}.atom?key=${'b'.repeat(64)}`,
      'other-room': 'https://evil.example/',
    },
  });
  assert.deepEqual(good, {
    ...who,
    name: 'Bo',
    image: '',
    groups: [{ room: 'friday-evening', name: 'Friday' }],
    marks: { 'friday-evening': { 'note-1': [{ start: 0, end: 4, color: 'gold' }] } },
    hidden: { 'friday-evening': ['note-2'] },
    feeds: { 'friday-evening': `https://a.example/api/feeds/${'a'.repeat(64)}.atom?key=${'b'.repeat(64)}` },
  });
  assert.deepEqual(sound(good), good);
  for (const bad of [null, {}, { ...who, token: 'short' }, { ...who, id: 'x' }, { ...who, name: '' }])
    assert.throws(() => sound(bad), /new code/);
});
