// A visit to a finished site: pnpm run test:site staging|live|<address> [commit]
//
// With a commit it first waits until the site has that version. On the live site it only looks.
// Anywhere else it starts a group on a computer, joins it on a phone, and writes from both.
import { appears, browser, inside, report } from './chrome.mjs';

const SITES = {
  staging: 'https://chapter-staging.bohatyrr.workers.dev/',
  live: 'https://chapter-council.bohatyrr.workers.dev/',
};
const [where = 'staging', commit = ''] = process.argv.slice(2);
const url = SITES[where] ?? new URL('/', where).href;
const looksOnly = url === SITES.live;

const get = async (path) => (await fetch(url + path, { signal: AbortSignal.timeout(15_000) })).text();
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const versionOf = async () => {
  const page = await get('').catch(() => '');
  return page.match(/<meta name="version" content="([^"]*)"/)?.[1] ?? '';
};

// Around an update Cloudflare gives the old and the new version in turns, so it has to say so a few times.
async function arrived() {
  console.log(`Waiting for ${commit.slice(0, 7)} at ${url}`);
  const until = Date.now() + 10 * 60_000;
  for (let seen = 0; seen < 4; await pause(seen ? 2000 : 5000)) {
    const [, its] = (await versionOf()).split(' ');
    seen = its && commit.startsWith(its) ? seen + 1 : 0;
    if (!seen && Date.now() > until) return false;
  }
  return true;
}
if (commit && !(await arrived())) {
  const version = (await versionOf()) || 'an older version';
  console.log(`It never came: the site still has "${version}". Did the build at Cloudflare fail?`);
  process.exit(1);
}
const version = (await versionOf()) || 'a version that does not say which';
console.log(`${url} has ${version}. ${looksOnly ? 'Only looking.' : 'Looking and writing.'}`);

const { is, end } = report(where);
const chrome = await browser();

async function look(page) {
  is('the server answers', JSON.parse(await get('api/health')).ok);
  is('the world map has its numbers', Array.isArray(JSON.parse(await get('api/world')).countries));
  is('/privacy is there', /<h1[^>]*>[^<]*Privacy/.test(await get('privacy')));
  is('/terms is there', /<h1[^>]*>[^<]*Terms/.test(await get('terms')));
  await page.goto(url);
  is('the front door opens', await appears(page.locator('.welcome h1')));
  await page.goto(`${url}?example`);
  await page.locator('.room .note').first().waitFor();
  is('the example has its notes', (await page.locator('.room .note').count()) > 2);
}

async function start(page) {
  await page.goto(`${url}?start`);
  await page.locator('#circle-name').fill('Robot check');
  await page.locator('#your-name').fill('Robot');
  await page.getByRole('button', { name: 'Start the group' }).click();
  await inside(page);
  const room = new URL(page.url()).searchParams.get('room');
  is('a new group starts', !!room);
  // Nobody lives there: off the world map, which counts real groups.
  const hidden = await page.evaluate(async (room) => {
    const { id, token } = JSON.parse(localStorage.getItem('chapter.identity'));
    const response = await fetch(`/api/rooms/${room}/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ auth: { id, token }, command: { type: 'world-map', shown: false } }),
    });
    return response.ok;
  }, room);
  is('it stays off the world map', hidden);
  // The invitation comes by itself, as soon as the door is open.
  await page.locator('dialog[open]').getByRole('button', { name: 'Close' }).click();
  return room;
}

async function join(page, room) {
  await page.goto(`${url}?room=${room}`);
  await page.locator('#your-name').fill('Second robot');
  await page.getByRole('button', { name: 'Knock' }).click();
  await inside(page);
  is('somebody else can join by the link', true);
}

async function write(page, text) {
  await page.getByRole('button', { name: 'Write a note' }).first().click();
  await page.locator('.writer textarea').fill(text);
  await page.locator('.writer').getByRole('button', { name: 'Add', exact: true }).click();
}

try {
  const phone = await chrome.device('phone');
  await look(phone);
  if (!looksOnly) {
    const computer = await chrome.device('computer');
    await join(phone, await start(computer));
    const [ours, theirs] = ['Written on the computer', 'Written on the phone'];
    const has = (page, text) => appears(page.locator('.note', { hasText: text }));
    await write(computer, ours);
    is('a note from the computer is on the phone', await has(phone, ours));
    await write(phone, theirs);
    is('a note from the phone is on the computer', await has(computer, theirs));
    await phone.reload();
    await inside(phone);
    is('both are still there after opening it again', (await has(phone, ours)) && (await has(phone, theirs)));
  }
  is('nothing broke on the page', !chrome.errors.length, chrome.errors.join('\n'));
} catch (error) {
  is('it ran to the end', false, [error.message, ...chrome.errors].join('\n'));
} finally {
  await chrome.close();
}
end();
