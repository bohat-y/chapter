// Will today's groups open in the next version? pnpm run test:notebooks
//
// Builds the version that is live now (`main`), writes a notebook with it, and starts this version
// on the same storage and the same phone. Everything has to be there, and the same. There is no way
// back from some releases, so this runs before every one of them. First `pnpm run build`.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { root } from '../workerd.mjs';
import { browser, inside, report } from './chrome.mjs';
import { serve } from './serve.mjs';

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const live = git('rev-parse', process.argv[2] ?? 'origin/main');
const here = git('rev-parse', 'HEAD');
if (live === here && !git('status', '--porcelain')) {
  console.log('This is the live version itself: nothing to compare.');
  process.exit();
}

const ROOM = 'an-older-notebook';
const DOT =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIwMhQAgBDrwP9ZQmR3wAAAABJRU5ErkJggg==';
const ANNA = { id: 'older-anna-identity', token: '0'.repeat(48) };
const BEN = { id: 'older-ben-identity', token: '1'.repeat(48) };

const { is, end } = report('Older notebooks');
const work = mkdtempSync(join(tmpdir(), 'chapter-notebooks-'));
const disk = join(work, 'disk');
let site, chrome;

// The live version, built in a folder of its own.
function buildLive() {
  const folder = join(work, 'live');
  git('worktree', 'prune');
  git('worktree', 'add', '--detach', folder, live);
  const env = { ...process.env, DO_NOT_TRACK: '1' };
  for (const command of ['install --frozen-lockfile --prefer-offline --silent', 'run build']) {
    try {
      execFileSync('pnpm', command.split(' '), { cwd: folder, stdio: 'pipe', encoding: 'utf8', env });
    } catch (error) {
      throw new Error(`pnpm ${command}\n${(error.stdout + error.stderr).slice(-2000)}`);
    }
  }
  return folder;
}

const api = (path, body) => {
  const headers = { 'Content-Type': 'application/json' };
  const init = body && { method: 'POST', headers, body: JSON.stringify(body) };
  return fetch(`${site.url}api/rooms/${ROOM}${path}`, init);
};
const read = async () => (await api('')).json();
async function say(auth, command) {
  const response = await api('/command', { auth, command });
  const reply = await response.json();
  if (!response.ok) throw new Error(`${command.type}: ${reply.error}`);
  return reply.state;
}

// Something of everything there is. Says which notes to look at later.
async function writeNotebook() {
  await fetch(`${site.url}api/rooms/${ROOM}`, { method: 'PUT' });
  const { topics } = await say(ANNA, { type: 'join', name: 'Anna', persona: 'lewis' });
  const topicId = topics[0].id;
  const add = async (who, note) => {
    const { topics } = await say(who, { type: 'add-note', topicId, ...note });
    return topics[0].notes.at(-1);
  };
  await say(BEN, { type: 'join', name: 'Ben', persona: 'peter' });
  await say(ANNA, { type: 'rename-circle', name: 'Thursday evening' });
  await add(ANNA, { kind: 'question', body: 'What stayed with you?' });
  const his = await add(BEN, { body: 'Grace, in John 1:16' });
  await add(ANNA, { kind: 'prayer', body: 'For Ben’s family' });
  await add(ANNA, { kind: 'image', body: 'The table', image: DOT });
  const stroke = {
    color: '#293d35',
    width: 2.5,
    points: [
      [0.1, 0.1],
      [0.5, 0.6],
    ],
  };
  await add(BEN, { kind: 'sketch', body: '', drawing: [stroke] });
  const mine = await add(ANNA, { body: 'First thought' });
  const edit = { type: 'edit-note', topicId, noteId: mine.id, revision: mine.revision };
  await say(ANNA, { ...edit, body: 'First thought, written again' });
  await say(ANNA, { type: 'reply', topicId, noteId: his.id, body: 'Yes, that one' });
  await say(ANNA, { type: 'reaction', topicId, noteId: his.id, reaction: 'heart' });
  await say(BEN, { type: 'move-note', topicId, noteId: his.id, index: 0 });
  await say(BEN, { type: 'save-theme', title: 'Doubt and certainty' });
  const supper = { title: 'Supper', date: '2027-01-14', weeks: 3, time: '19:30', place: 'At Ben’s' };
  const planned = await say(ANNA, { type: 'create-topic', ...supper });
  await say(BEN, { type: 'attend', topicId: planned.topics[1].id, answer: 'yes' });
  await say(ANNA, { type: 'world-map', shown: false });
  const { url: feed } = await (await api('/subscription', { auth: ANNA, action: 'issue' })).json();
  return { topicId, his, mine, feed };
}

// What a version shows of it, besides the notebook itself.
async function look({ topicId, mine }) {
  const state = await read();
  const { image } = state.topics[0].notes.find((n) => n.kind === 'image');
  const photo = Buffer.from(await (await fetch(new URL(image, site.url))).arrayBuffer()).toString('base64');
  const { versions } = await (await api('/history', { auth: ANNA, topicId, noteId: mine.id })).json();
  return { state, photo, versions };
}

// Everything that was there and is not there now, or not the same. What is new is fine.
function lost(was, now, at = 'notebook') {
  if (Array.isArray(was)) {
    if (!Array.isArray(now)) return [at];
    const named = was.every((x) => x?.id);
    const twin = (x, i) => (named ? now.find((y) => y.id === x.id) : now[i]);
    const inside = was.flatMap((x, i) => lost(x, twin(x, i), `${at}[${named ? x.id : i}]`));
    return now.length < was.length ? [`${at}: ${was.length}, now ${now.length}`, ...inside] : inside;
  }
  if (was && typeof was === 'object') {
    if (!now || typeof now !== 'object') return [at];
    return Object.keys(was).flatMap((key) => lost(was[key], now[key], `${at}.${key}`));
  }
  return was === now ? [] : [`${at}: ${JSON.stringify(was)}, now ${JSON.stringify(now)}`];
}

try {
  console.log(`Building the live version, ${live.slice(0, 7)}`);
  site = await serve({ from: buildLive(), disk });
  chrome = await browser();
  const written = await writeNotebook();
  const { topicId, his, mine, feed } = written;
  const phone = await chrome.device('phone', {
    'chapter.identity': { ...ANNA, name: 'Anna', persona: 'lewis' },
    [`chapter.notehl.${ROOM}`]: { [his.id]: [{ start: 0, end: 5, color: 'gold' }] },
  });
  const openIt = async () => {
    await phone.goto(`${site.url}?room=${ROOM}`);
    await inside(phone);
    await phone.getByText('Grace, in').first().waitFor();
  };
  await openIt();
  const was = await look(written);
  const { port } = site;
  await site.stop();

  const { topics } = was.state;
  console.log(`${topics.length} gatherings, ${topics[0].notes.length} notes. Now this version, ${here.slice(0, 7)}`);
  site = await serve({ disk, port }); // the same address, so that the phone knows it
  const now = await look(written);
  const gone = lost(was.state, now.state);
  is('the whole notebook is there, and the same', !gone.length, gone.join('\n       '));
  is('the photo too', now.photo === was.photo && now.photo === DOT.split(',')[1]);
  is('earlier versions of a note', now.versions.length === 2 && !lost(was.versions, now.versions).length);
  is('the feed keeps its address', (await (await fetch(feed)).text()).includes('Grace, in John 1:16'));

  await openIt();
  is('the same phone goes straight in', !(await phone.locator('.welcome').count()));
  is('it shows what was written', (await phone.getByText('First thought, written again').count()) > 0);
  const marked = await phone
    .locator('.note mark')
    .first()
    .innerText()
    .catch((error) => error.message);
  is('its highlight is still on the words', marked === 'Grace', marked);
  const body = 'Written in the new version';
  const next = await say(ANNA, { type: 'edit-note', topicId, noteId: mine.id, revision: 2, body });
  is('the same person can go on writing', next.topics[0].notes.find((n) => n.id === mine.id).revision === 3);
  await phone.getByText(body).first().waitFor();
  is('nothing broke on the page', !chrome.errors.length, chrome.errors.join('\n'));
} catch (error) {
  is('it ran to the end', false, error.stack);
} finally {
  await chrome?.close();
  await site?.stop();
  rmSync(work, { recursive: true, force: true });
  git('worktree', 'prune');
}
end();
