// Pictures for phone and computer, of groups with one to six people, to look at after a change:
// node scripts/shoot.mjs [url] [how many people, like 1,4,6]
// The app has to be running. The pictures go into screenshots/, which stays on your computer.
import { browser, inside } from '../tests/browser/chrome.mjs';

const [url = 'http://127.0.0.1:4174/', counts = '1,2,3,4,6'] = process.argv.slice(2);
const FIGURES = ['lewis', 'chesterton', 'augustine', 'peter'];
const NOTES = [
  { body: 'Understanding is not the same as agreeing. There is room to listen before we decide.' },
  { body: 'When has disagreement drawn us closer?', kind: 'question' },
  { body: 'Romans 12:18 keeps coming back to me: as far as it depends on you.' },
];

// Always the same people in the same groups, so that a second run adds nothing.
const people = ['Anna', 'Mara', 'Jonah', 'Leah', 'Ruth', 'Eli'].map((name, i) => {
  const id = `for-pictures-${name.toLowerCase()}`;
  return { id, token: id.padEnd(64, 'x'), name, persona: FIGURES[i % FIGURES.length] };
});

async function ask(path, method, body) {
  const headers = { 'Content-Type': 'application/json' };
  const response = await fetch(new URL(path, url), { method, headers, body: JSON.stringify(body) });
  const answer = await response.json();
  if (!response.ok) throw new Error(answer.error);
  return answer;
}

async function group(room, members) {
  const say = async ({ id, token }, command) =>
    (await ask(`api/rooms/${room}/command`, 'POST', { auth: { id, token }, command })).state;
  await ask(`api/rooms/${room}`, 'PUT');
  let state;
  for (const { name, persona, ...who } of members) state = await say(who, { type: 'join', name, persona });
  const [{ id: topicId, notes }] = state.topics;
  if (notes.length) return;
  for (const [i, note] of NOTES.entries()) {
    await say(members[i % members.length], { type: 'add-note', kind: 'thought', topicId, ...note });
  }
}

const chrome = await browser();
for (const count of counts.split(',').map(Number)) {
  const room = `for-pictures-${count}`;
  await group(room, people.slice(0, count));
  for (const kind of ['phone', 'computer']) {
    const page = await chrome.device(kind, { 'chapter.identity': people[0] });
    await page.goto(new URL(`?room=${room}`, url).href);
    await inside(page);
    await page.waitForTimeout(1500); // everybody has sat down
    await page.screenshot({ path: `screenshots/${count}-${kind}.png` });
    await page.close();
  }
  console.log(`screenshots/${count}-phone.png and ${count}-computer.png`);
}
await chrome.close();
if (chrome.errors.length) console.log('Errors on the page:', chrome.errors);
