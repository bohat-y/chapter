// Will today's groups open in the next version? pnpm run test:notebooks
//
// Builds the version that is live now (`main`), writes a notebook with it, and starts this version
// on the same storage and the same phone. Everything has to be there, and the same. There is no way
// back from some releases, so this runs before every one of them. First `pnpm run build`.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browser, inside, report } from './browser.mjs';
import { freePort, root, serve } from './serve.mjs';

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const live = git('rev-parse', process.argv[2] ?? 'origin/main'),
  here = git('rev-parse', 'HEAD');
if (live === here && !git('status', '--porcelain')) {
  console.log('This is the live version itself: nothing to compare.');
  process.exit();
}

const ROOM = 'an-older-notebook',
  DOT =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIwMhQAgBDrwP9ZQmR3wAAAABJRU5ErkJggg==';
const [ANNA, BEN] = ['Anna', 'Ben'].map((name, i) => ({
  id: `older-${name.toLowerCase()}-identity`,
  token: String(i).repeat(48),
  name,
  persona: ['lewis', 'peter'][i],
}));
const HIGHLIGHT = (note) => ({ [note]: [{ start: 0, end: 5, color: 'gold' }] });

// Everything that was there and is not there now, or not the same. What is new is fine.
function lost(was, now, at = 'notebook') {
  if (Array.isArray(was)) {
    if (!Array.isArray(now)) return [at];
    const named = was.every((x) => x?.id);
    return [
      ...(now.length < was.length ? [`${at}: ${was.length}, now ${now.length}`] : []),
      ...was.flatMap((x, i) => lost(x, named ? now.find((y) => y.id === x.id) : now[i], `${at}[${named ? x.id : i}]`)),
    ];
  }
  if (was && typeof was === 'object')
    return now && typeof now === 'object' ? Object.keys(was).flatMap((k) => lost(was[k], now[k], `${at}.${k}`)) : [at];
  return was === now ? [] : [`${at}: ${JSON.stringify(was)}, now ${JSON.stringify(now)}`];
}

git('worktree', 'prune');
const work = mkdtempSync(join(tmpdir(), 'chapter-notebooks-')),
  older = join(work, 'live'),
  disk = join(work, 'disk'),
  port = await freePort();
const { is, end } = report('Older notebooks');
let site, chrome;
const api = (path, body) =>
  fetch(
    `${site.url}api/rooms/${ROOM}${path}`,
    body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  );
const say = async ({ id, token }, command) => {
  const response = await api('/command', { auth: { id, token }, command }),
    reply = await response.json();
  if (!response.ok) throw new Error(`${command.type}: ${reply.error}`);
  return reply.state;
};
const history = async (topicId, noteId) =>
  (await (await api('/history', { auth: { id: ANNA.id, token: ANNA.token }, topicId, noteId })).json()).versions;
const openIt = async (page) => {
  await page.goto(`${site.url}?room=${ROOM}`);
  await inside(page);
};

try {
  console.log(`Building the live version, ${live.slice(0, 7)}`);
  git('worktree', 'add', '--detach', older, live);
  const run = (...args) => {
    try {
      execFileSync('pnpm', args, {
        cwd: older,
        stdio: 'pipe',
        encoding: 'utf8',
        env: { ...process.env, DO_NOT_TRACK: '1' },
      });
    } catch (e) {
      throw new Error(`pnpm ${args.join(' ')}\n${(e.stdout + e.stderr).slice(-2000)}`);
    }
  };
  run('install', '--frozen-lockfile', '--prefer-offline', '--silent');
  run('run', 'build');
  chrome = await browser();

  site = await serve({ from: older, disk, port });
  await fetch(`${site.url}api/rooms/${ROOM}`, { method: 'PUT' });
  let state = await say(ANNA, { type: 'join', name: ANNA.name, persona: ANNA.persona });
  await say(BEN, { type: 'join', name: BEN.name, persona: BEN.persona });
  await say(ANNA, { type: 'rename-circle', name: 'Thursday evening' });
  const topicId = state.topics[0].id;
  await say(ANNA, { type: 'add-note', topicId, kind: 'question', body: 'What stayed with you?' });
  await say(BEN, { type: 'add-note', topicId, body: 'Grace, in John 1:16' });
  await say(ANNA, { type: 'add-note', topicId, kind: 'prayer', body: 'For Ben’s family' });
  await say(ANNA, { type: 'add-note', topicId, kind: 'image', body: 'The table', image: DOT });
  await say(BEN, {
    type: 'add-note',
    topicId,
    kind: 'sketch',
    body: '',
    drawing: [
      {
        color: '#293d35',
        width: 2.5,
        points: [
          [0.1, 0.1],
          [0.5, 0.6],
        ],
      },
    ],
  });
  state = await say(ANNA, { type: 'add-note', topicId, body: 'First thought' });
  const mine = state.topics[0].notes.find((n) => n.body === 'First thought'),
    his = state.topics[0].notes.find((n) => n.authorId === BEN.id && n.kind === 'thought');
  await say(ANNA, {
    type: 'edit-note',
    topicId,
    noteId: mine.id,
    revision: mine.revision,
    body: 'First thought, written again',
  });
  await say(ANNA, { type: 'reply', topicId, noteId: his.id, body: 'Yes, that one' });
  await say(ANNA, { type: 'reaction', topicId, noteId: his.id, reaction: 'heart' });
  await say(BEN, { type: 'move-note', topicId, noteId: his.id, index: 0 });
  await say(BEN, { type: 'save-theme', title: 'Doubt and certainty' });
  await say(ANNA, {
    type: 'create-topic',
    title: 'Supper',
    date: '2027-01-14',
    weeks: 3,
    time: '19:30',
    place: 'At Ben’s',
  });
  state = await say(BEN, {
    type: 'attend',
    topicId: (await say(ANNA, { type: 'world-map', shown: false })).topics[1].id,
    answer: 'yes',
  });
  const { url: feed } = await (
    await api('/subscription', { auth: { id: ANNA.id, token: ANNA.token }, action: 'issue' })
  ).json();

  const { name, persona, ...key } = ANNA;
  const phone = await chrome.device('phone', {
    'chapter.identity': { ...key, name, persona },
    [`chapter.notehl.${ROOM}`]: HIGHLIGHT(his.id),
  });
  await openIt(phone);
  await phone.getByText('Grace, in').first().waitFor();
  const photoOf = (s) => s.topics[0].notes.find((n) => n.kind === 'image').image,
    bytes = async (s) =>
      Buffer.from(await (await fetch(new URL(photoOf(s), site.url))).arrayBuffer()).toString('base64');
  const was = await (await api('')).json(),
    photo = await bytes(was),
    versions = await history(topicId, mine.id);
  await site.stop();
  console.log(
    `Written with it: ${was.topics.length} gatherings, ${was.topics[0].notes.length} notes. Now this version, ${here.slice(0, 7)}`,
  );

  site = await serve({ disk, port });
  const now = await (await api('')).json(),
    gone = lost(was, now);
  is('the whole notebook is there, and the same', !gone.length, gone.join('\n       '));
  is('the photo too', (await bytes(now)) === photo && photo === DOT.split(',')[1]);
  is('earlier versions of a note', !lost(versions, await history(topicId, mine.id)).length && versions.length === 2);
  is('the feed keeps its address', (await (await fetch(feed)).text()).includes('Grace, in John 1:16'));
  await openIt(phone);
  is('the same phone goes straight in', !(await phone.locator('.welcome').count()));
  is(
    'it shows what was written',
    (await phone.getByText('Grace, in').first().isVisible()) &&
      (await phone.getByText('First thought, written again').count()) > 0,
  );
  is(
    'its highlight is still on the words',
    (await phone
      .locator('.note mark')
      .first()
      .innerText()
      .catch((e) => e.message)) === 'Grace',
    await phone.locator('.note').first().innerHTML(),
  );
  const next = await say(ANNA, {
    type: 'edit-note',
    topicId,
    noteId: mine.id,
    revision: 2,
    body: 'Written in the new version',
  });
  is('the same person can go on writing', next.topics[0].notes.find((n) => n.id === mine.id).revision === 3);
  await phone.getByText('Written in the new version').first().waitFor();
  is('nothing broke on the page', !chrome.errors.length, chrome.errors.join('\n'));
} catch (error) {
  is('it ran to the end', false, error.stack);
} finally {
  await chrome?.close();
  await site?.stop();
  try {
    git('worktree', 'remove', '--force', older);
  } catch {
    /* it was never made */
  }
  rmSync(work, { recursive: true, force: true });
}
end();
